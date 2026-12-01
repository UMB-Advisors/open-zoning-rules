# Pre-push fingerprint hook

TL;DR: `.githooks/pre-push` runs `ozr.fingerprints` on every commit being pushed, before it is public, and blocks the push on a hit or when the key is missing. CI runs the same check, but only after the content is already on GitHub.

Install once per clone (worktrees share it). This machine's global `core.hooksPath` shim runs the clone's own `.git/hooks/pre-push`, so copy the hook there rather than changing `core.hooksPath`:

```sh
cp .githooks/pre-push .githooks/fingerprint_push.py "$(git rev-parse --git-common-dir)/hooks/"
```

Without a global hooks path, `git config core.hooksPath .githooks` also works.

Key, one of:
- `export FINGERPRINT_KEY=...` for the session, or
- `git config ozr.fingerprintKeyRef 'op://<vault>/<item>/<field>'` to read it from 1Password (`op` CLI) at push time.

What it scans, per pushed ref, read from git objects (never the checkout): the ref name; an annotated tag's message; for every commit the remote does not have (measured against `git ls-remote`, not a possibly stale remote-tracking ref), its message and every line it adds; and every tracked file at the tip. Digests are the union of `policy/fingerprints.txt` at the pushed commit, HEAD and `<remote>/main`. Any error blocks the push. Terms are never printed, only where the hit is.

Runtime: plain `python3` (standard library only) with the clone's `pipeline/` on the path; no `uv sync` or virtualenv is needed, so it works in a fresh worktree and without network access to PyPI.

Reinstall after the hook changes on `main` (the copy in `.git/hooks` does not update itself).
