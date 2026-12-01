"""Pre-push fingerprint scan: everything a push would make public, read from git objects.

Called by .githooks/pre-push with the remote name and URL as arguments and git's ref lines on
stdin. Exit 0 to allow the push, anything else to block it. Any error blocks it. Terms are never
printed, and neither is a path or ref name that contains one.

Scanned, per pushed ref: the ref name; every annotated tag object in the chain; for every commit
the remote does not already have (measured against `git ls-remote`), its full commit object
(author, committer, message) and every file it writes, path and content; and at the
tip, every tracked path and file. Texts are scanned whole, so a term wrapped across a line break
still matches. Each changed file is scanned whole as it stands after the commit.
Digests are the union of policy/fingerprints.txt at every pushed commit, HEAD, local
main, every remote-tracking main and every live remote tip present locally, so an old branch or a
commit that edits the policy cannot drop a fingerprint.
"""

from __future__ import annotations

import os
import subprocess
import sys

from ozr.fingerprints import MAX_FILE_SIZE, find_hits

POLICY = "policy/fingerprints.txt"


def git(*args: str, ok: tuple[int, ...] = (0,), stdin: bytes | None = None) -> tuple[int, bytes]:
    # the hook's own environment (GIT_DIR and friends) names the repository being pushed: keep it
    p = subprocess.run(["git", *args], input=stdin if stdin is not None else b"", capture_output=True, env=os.environ)
    if p.returncode not in ok:
        raise RuntimeError(f"git {args[0]} failed ({p.returncode}): {p.stderr.decode(errors='replace').strip()}")
    return p.returncode, p.stdout


def text(*args: str, stdin: str | None = None) -> str:
    return git(*args, stdin=stdin.encode() if stdin is not None else None)[1].decode("utf-8", errors="replace")


def is_zero(sha: str) -> bool:
    return set(sha) == {"0"}


def commit_of(rev: str) -> str | None:
    """The commit a rev names, None when it does not exist; any other git error raises."""
    code, out = git("rev-parse", "--verify", "--quiet", "--end-of-options", f"{rev}^{{commit}}", ok=(0, 1))
    return out.decode().strip() if code == 0 else None


def existing(shas: set[str]) -> list[str]:
    """The subset of shas that are commits present locally (one batch call); ls-remote also lists
    the peeled commit of every annotated tag, so tags are covered."""
    if not shas:
        return []
    out = text("cat-file", "--batch-check=%(objectname) %(objecttype)", stdin="\n".join(sorted(shas)) + "\n")
    return [line.split()[0] for line in out.splitlines() if line.endswith(" commit")]


def missing(shas: set[str]) -> list[str]:
    """The subset of shas with no object in this clone (one batch call)."""
    if not shas:
        return []
    out = text("cat-file", "--batch-check=%(objectname) %(objecttype)", stdin="\n".join(sorted(shas)) + "\n")
    return [line.split()[0] for line in out.splitlines() if line.endswith(" missing")]


def digests_at(commit: str) -> set[str]:
    entry = text("ls-tree", "--end-of-options", commit, "--", POLICY).split()
    if not entry:
        return set()
    if entry[0] not in ("100644", "100755") or entry[1] != "blob":
        raise RuntimeError(f"{POLICY} at {commit[:12]} is not a regular file")
    lines = git("cat-file", "blob", entry[2])[1].decode("utf-8").split("\n")
    return {line.strip().lower() for line in lines if line.strip() and not line.lstrip().startswith("#")}


def load_key() -> str:
    key = os.environ.get("FINGERPRINT_KEY", "").strip()
    if key:
        return key
    code, out = git("config", "--get", "ozr.fingerprintKeyRef", ok=(0, 1))
    ref = out.decode().strip() if code == 0 else ""
    if ref:
        if not ref.startswith("op://"):
            raise RuntimeError("ozr.fingerprintKeyRef must be an op:// reference")
        p = subprocess.run(["op", "read", "--", ref], stdin=subprocess.DEVNULL, capture_output=True, text=True)
        if p.returncode == 0:
            return p.stdout.strip()
        print(f"pre-push: op read failed: {p.stderr.strip()}", file=sys.stderr)
    return ""


def changed_files(commit: str):
    """(path, text) for every file the commit adds, copies, modifies, renames or retypes, scanned whole
    as it stands after the commit (merges: against the first parent). Raw -z output: no path quoting."""
    parents = text("rev-list", "--parents", "-n", "1", commit).split()[1:]
    base = [parents[0]] if parents else ["--root"]
    raw = git("diff-tree", "-r", "-z", "--no-commit-id", "--diff-filter=ACMRT", "-M", *base, commit)[1]
    fields = raw.decode("utf-8", errors="replace").split("\0")
    i = 0
    while i < len(fields) and fields[i]:
        meta = fields[i].lstrip(":").split()
        _old_mode, new_mode, _old_sha, new_sha, status = meta
        paths = 2 if status[0] in "RC" else 1
        name = fields[i + paths]
        i += 1 + paths
        yield name, blob_text(new_mode, new_sha)


def blob_text(mode: str, sha: str) -> str:
    """A file's or symlink target's text up to MAX_FILE_SIZE; empty for gitlinks, binaries and big files."""
    if mode not in ("100644", "100755", "120000"):  # 120000: a symlink's target path is published too
        return ""
    if int(text("cat-file", "-s", sha).strip()) > MAX_FILE_SIZE:
        return ""
    data = git("cat-file", "blob", sha)[1]
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):  # UTF-16 text, as Windows and Excel export it
        return data.decode("utf-16", errors="replace")
    if b"\0" in data:  # git's binary test, but valid UTF-8 with a stray NUL is text (CI reads it)
        try:
            return data.decode("utf-8")
        except UnicodeDecodeError:
            return ""
    return data.decode("utf-8", errors="replace")  # a Latin-1 byte must not hide the rest of the file


def tree_files(commit: str):
    """(path, text) for every tracked blob at the commit; paths alone for gitlinks and binaries."""
    out = git("ls-tree", "-r", "-l", "-z", "--end-of-options", commit)[1].decode("utf-8", errors="replace")
    for entry in out.split("\0"):
        if not entry:
            continue
        meta, name = entry.split("\t", 1)
        mode, _kind, sha, _size = meta.split()
        yield name, blob_text(mode, sha)


def main(argv: list[str]) -> int:
    remote = argv[1] if len(argv) > 1 else "origin"
    url = argv[2] if len(argv) > 2 else remote
    refs = [line.split() for line in sys.stdin.read().split("\n") if line.strip()]
    pushes = [(lsha, rref) for _lref, lsha, rref, _rsha in refs if not is_zero(lsha)]
    if not pushes:
        return 0
    git("rev-parse", "--git-dir")  # raises unless the hook is inside the repository being pushed

    # what the remote really has now, not a possibly stale remote-tracking ref
    advertised = [line.split("\t") for line in text("ls-remote", "--", url).splitlines() if "\t" in line]
    live = {sha for sha, _ref in advertised}
    known = existing(live)
    # the remote's policy lives on its HEAD and main; a clone that has not fetched them cannot know it
    # (other advertised refs, such as GitHub's refs/pull/*, are never fetched and are not required)
    policy_tips = {sha for sha, ref in advertised if ref in ("HEAD", "refs/heads/main")}
    if missing(policy_tips):
        print(
            "pre-push: blocked: the remote's main has commits this clone has not fetched, so its policy cannot"
            " be checked. Run git fetch and push again.",
            file=sys.stderr,
        )
        return 1

    targets: dict[str, str] = {}
    for lsha, rref in pushes:
        target = commit_of(lsha)
        if target is None:
            raise RuntimeError("a pushed ref does not point at a commit")
        targets[rref] = target
    new: dict[str, list[str]] = {
        rref: text("rev-list", "--stdin", stdin="\n".join([t, "--not", *known]) + "\n").split()
        for rref, t in targets.items()
    }

    policy_revs = {*targets.values(), *(c for cs in new.values() for c in cs), *known, *existing(policy_tips)}
    for rev in ["HEAD", "refs/heads/main", *text("for-each-ref", "--format=%(refname)", "refs/remotes/").split()]:
        if rev == "HEAD" or rev == "refs/heads/main" or rev.endswith("/main"):
            c = commit_of(rev)
            if c:
                policy_revs.add(c)
    digests: set[str] = set()
    for c in policy_revs:
        digests |= digests_at(c)
    if not digests:
        print("pre-push: no fingerprints configured")
        return 0
    key = load_key()
    if not key:
        print("pre-push: blocked. Fingerprints are configured but FINGERPRINT_KEY is not available.", file=sys.stderr)
        print(
            "pre-push: export FINGERPRINT_KEY, or: git config ozr.fingerprintKeyRef 'op://<vault>/<item>/<field>'",
            file=sys.stderr,
        )
        return 1

    def hit(value: str) -> bool:
        return bool(find_hits(value, digests, key))

    def where(path: str) -> str:
        return "a path that itself contains a term" if hit(path) else path

    hits: list[str] = []
    for lsha, rref in pushes:
        label = "a ref whose name contains a term" if hit(rref) else rref
        if label != rref:
            hits.append(f"{label}: ref name: fingerprint hit")
        obj = lsha
        while text("cat-file", "-t", obj).strip() == "tag":
            body = text("cat-file", "-p", obj)
            if hit(body):
                hits.append(f"{label}: tag message ({obj[:12]}): fingerprint hit")
            obj = body.split("\n", 1)[0].split()[1]
        for commit in new[rref]:
            short = commit[:12]
            if hit(text("cat-file", "-p", commit)):
                hits.append(f"{label}: commit {short} (author, committer or message): fingerprint hit")
            for path, body in changed_files(commit):
                if hit(path) or hit(body):
                    hits.append(f"{label}: commit {short} writes {where(path)}: fingerprint hit")
        for name, body in tree_files(targets[rref]):
            if hit(name) or hit(body):
                hits.append(f"{label}: {where(name)}: fingerprint hit")

    if hits:
        print("\n".join(sorted(set(hits))), file=sys.stderr)
        print("pre-push: blocked: fingerprint hits above (terms are never printed).", file=sys.stderr)
        return 1
    print(f"pre-push: fingerprints ok ({len(pushes)} ref(s))")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv))
    except Exception as exc:  # any failure blocks the push
        print(f"pre-push: blocked: the fingerprint scan failed: {exc}", file=sys.stderr)
        sys.exit(1)
