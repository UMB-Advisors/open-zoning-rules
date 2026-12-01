"""Pre-push fingerprint scan: everything a push would make public, read from git objects.

Called by .githooks/pre-push with the remote name and URL as arguments and git's ref lines on
stdin. Exit 0 to allow the push, anything else to block it. Any error blocks it. Terms are never
printed, and neither is a path or ref name that contains one.

Scanned, per pushed ref: the ref name; every annotated tag object in the chain; for every commit
the remote does not already have (measured against `git ls-remote`), its full commit object
(author, committer, message), every path it adds or renames, and every line it adds; and at the
tip, every tracked path and file. Texts are scanned whole, so a term wrapped across a line break
still matches. Digests are the union of policy/fingerprints.txt at every pushed commit, HEAD, local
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
    """The subset of shas whose objects exist locally (one batch call)."""
    if not shas:
        return []
    out = text("cat-file", "--batch-check=%(objectname) %(objecttype)", stdin="\n".join(sorted(shas)) + "\n")
    return [line.split()[0] for line in out.splitlines() if not line.endswith(" missing")]


def digests_at(commit: str) -> set[str]:
    entry = text("ls-tree", "--end-of-options", commit, "--", POLICY).split()
    if not entry:
        return set()
    if entry[1] != "blob":
        raise RuntimeError(f"{POLICY} at {commit[:12]} is not a file")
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


def added_by(commit: str) -> tuple[list[str], dict[str, str]]:
    """Paths a commit adds or renames to, and the lines it adds per path (merges: against the first parent)."""
    parents = text("rev-list", "--parents", "-n", "1", commit).split()[1:]
    base = [parents[0]] if parents else ["--root"]
    names = text("diff-tree", "-r", "-z", "--name-only", "--diff-filter=ACRT", "-M", *base, commit).split("\0")
    patch = text("diff-tree", "-p", "-U0", "--text", "--no-color", "--no-ext-diff", "-r", *base, commit)
    lines: dict[str, list[str]] = {}
    path, in_hunk = "", False
    for line in patch.split("\n"):  # diffs delimit records by \n only; \r or \f inside a line is content
        if line.startswith("diff --git "):
            in_hunk = False
        elif not in_hunk and line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else line[4:]
        elif line.startswith("@@"):
            in_hunk = True
        elif in_hunk and line.startswith("+"):
            lines.setdefault(path, []).append(line[1:])
    return [n for n in names if n and n != commit], {p: "\n".join(v) for p, v in lines.items()}


def tree_files(commit: str):
    """(path, text) for every tracked blob at the commit; paths alone for gitlinks and binaries."""
    out = git("ls-tree", "-r", "-l", "-z", "--end-of-options", commit)[1].decode("utf-8", errors="replace")
    for entry in out.split("\0"):
        if not entry:
            continue
        meta, name = entry.split("\t", 1)
        _mode, kind, sha, size = meta.split()
        content = ""
        if kind == "blob" and int(size) <= MAX_FILE_SIZE:
            try:
                content = git("cat-file", "blob", sha)[1].decode("utf-8")
            except UnicodeDecodeError:
                content = ""
        yield name, content


def main(argv: list[str]) -> int:
    remote = argv[1] if len(argv) > 1 else "origin"
    url = argv[2] if len(argv) > 2 else remote
    refs = [line.split() for line in sys.stdin.read().split("\n") if line.strip()]
    pushes = [(lsha, rref) for _lref, lsha, rref, _rsha in refs if not is_zero(lsha)]
    if not pushes:
        return 0
    git("rev-parse", "--git-dir")  # raises unless the hook is inside the repository being pushed

    # what the remote really has now, not a possibly stale remote-tracking ref
    live = {line.split()[0] for line in text("ls-remote", "--", url).splitlines() if line.strip()}
    known = existing(live)

    targets: dict[str, str] = {}
    for lsha, rref in pushes:
        target = commit_of(lsha)
        if target is None:
            raise RuntimeError(f"{rref} does not point at a commit")
        targets[rref] = target
    new: dict[str, list[str]] = {
        rref: text("rev-list", "--stdin", stdin="\n".join([t, "--not", *known]) + "\n").split()
        for rref, t in targets.items()
    }

    policy_revs = {*targets.values(), *(c for cs in new.values() for c in cs), *known}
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
            names, added = added_by(commit)
            if any(hit(name) for name in names):
                hits.append(f"{label}: commit {short} adds a path that contains a term: fingerprint hit")
            for path, body in added.items():
                if hit(body):
                    hits.append(f"{label}: commit {short} adds {where(path)}: fingerprint hit")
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
