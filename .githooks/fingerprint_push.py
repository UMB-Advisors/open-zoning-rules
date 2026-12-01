"""Pre-push fingerprint scan: everything a push would make public, read from git objects.

Called by .githooks/pre-push with the remote name and URL as arguments and git's ref lines on
stdin. Exit 0 to allow the push, anything else to block it. Terms are never printed.

Scanned, per pushed ref: the ref name; an annotated tag's message; for every commit the remote
does not already have, its message and every line it adds; and every tracked file at the tip.
Digests are the union of policy/fingerprints.txt at the pushed commit, HEAD and <remote>/main, so
an old branch or a commit that edits the policy cannot drop a fingerprint.
"""

from __future__ import annotations

import os
import subprocess
import sys

from ozr.fingerprints import MAX_FILE_SIZE, find_hits

POLICY = "policy/fingerprints.txt"
# a scan must read this repository, never a caller's GIT_DIR, index or work tree
ENV = {k: v for k, v in os.environ.items() if k not in {"GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE"}}


def git(*args: str, ok: tuple[int, ...] = (0,)) -> tuple[int, bytes]:
    p = subprocess.run(["git", *args], stdin=subprocess.DEVNULL, capture_output=True, env=ENV)
    if p.returncode not in ok:
        raise RuntimeError(f"git {args[0]} failed ({p.returncode}): {p.stderr.decode(errors='replace').strip()}")
    return p.returncode, p.stdout


def text(*args: str) -> str:
    return git(*args)[1].decode("utf-8", errors="replace")


def is_zero(sha: str) -> bool:
    return set(sha) == {"0"}


def exists(rev: str) -> bool:
    return git("cat-file", "-e", rev, ok=(0, 1, 128))[0] == 0


def digests_at(rev: str) -> set[str]:
    if not exists(f"{rev}:{POLICY}"):
        return set()
    lines = text("show", f"{rev}:{POLICY}").splitlines()
    return {line.strip().lower() for line in lines if line.strip() and not line.lstrip().startswith("#")}


def load_key() -> str:
    key = os.environ.get("FINGERPRINT_KEY", "")
    if key:
        return key
    code, out = git("config", "--get", "ozr.fingerprintKeyRef", ok=(0, 1))
    ref = out.decode().strip() if code == 0 else ""
    if ref:
        p = subprocess.run(["op", "read", ref], stdin=subprocess.DEVNULL, capture_output=True, text=True)
        if p.returncode == 0:
            return p.stdout.strip()
        print(f"pre-push: op read failed: {p.stderr.strip()}", file=sys.stderr)
    return ""


def added_lines(commit: str) -> list[tuple[str, str]]:
    """(path, line) for every line the commit adds; a merge is diffed against its first parent."""
    parents = text("rev-list", "--parents", "-n", "1", commit).split()[1:]
    base = [parents[0]] if parents else ["--root"]
    patch = text("diff-tree", "-p", "-U0", "--text", "--no-color", "--no-ext-diff", "-r", *base, commit)
    out, path = [], ""
    for line in patch.splitlines():
        if line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else line[4:]
        elif line.startswith("+") and not line.startswith("+++"):
            out.append((path, line[1:]))
    return out


def tree_lines(commit: str):
    for name in text("ls-tree", "-r", "-z", "--name-only", commit).split("\0"):
        if not name:
            continue
        size = int(text("cat-file", "-s", f"{commit}:{name}").strip() or 0)
        if size > MAX_FILE_SIZE:
            continue
        blob = git("cat-file", "blob", f"{commit}:{name}")[1]
        try:
            content = blob.decode("utf-8")
        except UnicodeDecodeError:
            continue
        for number, line in enumerate(content.splitlines(), 1):
            yield name, number, line


def main(argv: list[str]) -> int:
    remote = argv[1] if len(argv) > 1 else "origin"
    url = argv[2] if len(argv) > 2 else remote
    refs = [line.split() for line in sys.stdin.read().splitlines() if line.strip()]
    pushes = [(lref, lsha, rref) for lref, lsha, rref, _ in refs if not is_zero(lsha)]
    if not pushes:
        return 0

    digests: set[str] = set()
    for rev in [sha for _, sha, _ in pushes] + ["HEAD", f"refs/remotes/{remote}/main"]:
        if exists(f"{rev}^{{commit}}"):
            digests |= digests_at(f"{rev}^{{commit}}")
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

    # what the remote really has now, not a possibly stale remote-tracking ref
    remote_shas = {line.split()[0] for line in text("ls-remote", url).splitlines() if line.strip()}
    known = [sha for sha in remote_shas if exists(f"{sha}^{{commit}}")]

    hits: list[str] = []
    for _lref, lsha, rref in pushes:
        if find_hits(rref, digests, key):
            hits.append(f"{rref}: ref name: fingerprint hit")
        target = lsha
        if text("cat-file", "-t", lsha).strip() == "tag":
            if any(find_hits(line, digests, key) for line in text("cat-file", "-p", lsha).splitlines()):
                hits.append(f"{rref}: tag message: fingerprint hit")
            target = text("rev-parse", f"{lsha}^{{commit}}").strip()
        commits = text("rev-list", target, "--not", *known).split() if known else text("rev-list", target).split()
        for commit in commits:
            short = commit[:12]
            for number, line in enumerate(text("log", "-1", "--format=%B", commit).splitlines(), 1):
                if find_hits(line, digests, key):
                    hits.append(f"{rref}: commit {short} message:{number}: fingerprint hit")
            for path, line in added_lines(commit):
                if find_hits(line, digests, key):
                    hits.append(f"{rref}: commit {short} adds {path}: fingerprint hit")
        for name, number, line in tree_lines(target):
            if find_hits(line, digests, key):
                hits.append(f"{rref}: {name}:{number}: fingerprint hit")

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
