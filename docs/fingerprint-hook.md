# Pre-push fingerprint hook

TL;DR: `.githooks/pre-push` runs `ozr.fingerprints` on every commit being pushed, before it is public, and blocks the push on a hit or when the key is missing. CI runs the same check, but only after the content is already on GitHub.

Install once per clone (worktrees share it). This machine's global `core.hooksPath` shim runs the clone's own `.git/hooks/pre-push`, so copy the hook there rather than changing `core.hooksPath`:

```sh
cp .githooks/pre-push "$(git rev-parse --git-common-dir)/hooks/pre-push"
```

Without a global hooks path, `git config core.hooksPath .githooks` also works.

Key, one of:
- `export FINGERPRINT_KEY=...` for the session, or
- `git config ozr.fingerprintKeyRef 'op://<vault>/<item>/<field>'` to read it from 1Password (`op` CLI) at push time.

What it scans, per pushed ref: every tracked file at the pushed commit (in a temporary detached worktree, not the checkout), and the messages of the commits being pushed (from what the remote had, else from the merge base with `main`, else the whole history). Terms are never printed, only `path:line: fingerprint hit`.
