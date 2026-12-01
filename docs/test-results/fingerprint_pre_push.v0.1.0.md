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

## Round 2: Gemini review (2026-12-01)
Gemini found that content added and removed before the tip, annotated tag messages, and branches that empty the policy were never scanned, and that errors, stdin and an inherited GIT_DIR could fail open. The hook was redesigned (`.githooks/fingerprint_push.py`, scanning git objects) and the suite grew to 13 tests.

New tests against the first hook (c366241), red:
```
FAILED tests/test_pre_push_hook.py::test_clean_push_with_key_passes - Asserti...
FAILED tests/test_pre_push_hook.py::test_term_added_then_removed_before_the_tip_blocks_the_push
FAILED tests/test_pre_push_hook.py::test_annotated_tag_message_blocks_the_push
FAILED tests/test_pre_push_hook.py::test_branch_that_empties_the_policy_is_still_checked
4 failed, 9 passed in 1.08s
```
(`test_clean_push_with_key_passes` now also asserts the scan reported "fingerprints ok", which the first hook never printed.)

Against the redesign, green: 13 passed. Full suite: 302 passed, 15 skipped; ruff clean. Against the real repo with no key: blocked, exit 1.
