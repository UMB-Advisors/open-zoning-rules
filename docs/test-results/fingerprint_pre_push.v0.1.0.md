# Pre-push fingerprint hook: failing-first evidence, v0.1.0

Tests: `tests/test_pre_push_hook.py` (5). Run 2026-12-01.

## Before the hook existed (red)
```
=========================== short test summary info ============================
FAILED tests/test_pre_push_hook.py::test_push_without_key_is_blocked - Assert...
FAILED tests/test_pre_push_hook.py::test_fingerprint_in_a_file_blocks_the_push
FAILED tests/test_pre_push_hook.py::test_fingerprint_in_a_commit_message_blocks_the_push
FAILED tests/test_pre_push_hook.py::test_scans_the_pushed_commit_not_the_checkout
4 failed, 1 passed in 0.37s
```
The one pass is the clean push, which needs no hook.

## First hook draft
`test_fingerprint_in_a_commit_message_blocks_the_push` failed: a first push to an empty remote had no merge base, so no commit messages were scanned. Fixed by scanning the whole history when there is nothing to measure from.

## After (green)
```
5 passed in 0.32s
```
Full suite: 294 passed, 15 skipped; ruff check and format clean.
