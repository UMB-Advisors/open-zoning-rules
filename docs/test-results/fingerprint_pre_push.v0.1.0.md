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

## Round 3: Gemini review round 2 (2026-12-01)
Confirmed and fixed: a git fatal error read as "no policy" (fail open); added lines starting with `++` and text after `\r` or `\f` in an added line went unscanned; paths, nested tag objects and author or committer fields were never scanned; a term wrapped across a line break was missed; a branch without the policy pushed from itself to a URL skipped the scan; submodule entries crashed the tree scan; tests inherited GIT_* variables and global config.

New tests against the round-2 hook (eba9ba5), red:
```
FAILED tests/test_pre_push_hook.py::test_added_line_starting_with_plus_plus_is_scanned
FAILED tests/test_pre_push_hook.py::test_carriage_return_inside_an_added_line_is_scanned
FAILED tests/test_pre_push_hook.py::test_path_containing_a_term_blocks_without_printing_it
FAILED tests/test_pre_push_hook.py::test_nested_annotated_tag_messages_are_scanned
FAILED tests/test_pre_push_hook.py::test_author_email_is_scanned - AssertionE...
FAILED tests/test_pre_push_hook.py::test_term_wrapped_across_a_line_break_is_scanned
FAILED tests/test_pre_push_hook.py::test_branch_without_policy_pushed_from_itself_to_a_url_is_still_checked
7 failed, 14 passed in 1.56s
```
Against the fix, green: 21 passed. Full suite: 310 passed, 15 skipped; ruff clean. Against the real repo with no key: blocked, exit 1.

## Round 4: Gemini review round 3 (2026-12-01)
Confirmed and fixed: a term formed across an existing and a new line, or exposed by deleting a line between, went unscanned (changed files are now scanned whole after each commit, which also caps size, skips binaries and avoids path quoting); a clone that had not fetched the remote passed as "no fingerprints configured" (now blocked with "git fetch"); a symlinked policy file counted as a policy; non-commit remote tips could crash the policy load; one error message printed a ref name.

New tests against 688c6f4, red:
```
FAILED tests/test_pre_push_hook.py::test_term_formed_across_an_existing_and_a_new_line_is_scanned
FAILED tests/test_pre_push_hook.py::test_term_exposed_by_a_deletion_is_scanned
FAILED tests/test_pre_push_hook.py::test_symlinked_policy_blocks_the_push - A...
FAILED tests/test_pre_push_hook.py::test_unfetched_remote_without_local_policy_blocks
4 failed, 25 passed in 2.23s
```
(The other 4 new tests pass on 688c6f4 too: those behaviours were already right and are now pinned.)
Against the fix, green: 29 passed. Full suite: 318 passed, 15 skipped; ruff clean. Against the real repo with no key: blocked, exit 1.

## Round 5: Gemini review round 4 (2026-12-01)
Confirmed and fixed: a clone with an older non-empty policy missed fingerprints added on an unfetched remote main (the remote's HEAD and main must now be present locally, whatever the local policy); symlink targets were never scanned; one non-UTF-8 byte hid a whole text file; requiring every advertised ref locally would have blocked forever on GitHub's never-fetched refs/pull/*.

New tests against 25c76bb, red:
```
FAILED tests/test_pre_push_hook.py::test_stale_local_policy_with_unfetched_remote_main_blocks
FAILED tests/test_pre_push_hook.py::test_symlink_target_with_a_term_is_scanned
FAILED tests/test_pre_push_hook.py::test_latin1_text_file_is_scanned - Assert...
3 failed, 30 passed in 2.51s
```
(`test_unfetched_pull_refs_do_not_block` passes on 25c76bb too and pins the GitHub case.)
Against the fix, green: 33 passed. Full suite: 322 passed, 15 skipped; ruff clean. Against the real GitHub remote with no key: reaches the key check and blocks, exit 1 (refs/pull/* do not trigger a false fetch block).

## Round 6: Gemini review round 5 (2026-12-01)
Confirmed and fixed: valid UTF-8 files with a stray NUL byte (which CI reads) and UTF-16 text files were skipped as binary; the wrapper's `uv run --project` would build a full environment in a fresh worktree or fail offline, although the scan needs only the standard library. The wrapper now runs plain `python3` with the repo's `pipeline/` on the path, and the tests exercise that production path (no more `OZR_PY` override).

New tests against 1b80980's scanner (with the new wrapper), red:
```
FAILED tests/test_pre_push_hook.py::test_utf8_file_with_a_stray_nul_is_scanned
FAILED tests/test_pre_push_hook.py::test_utf16_text_file_is_scanned - Asserti...
2 failed, 33 passed in 2.84s
```
Against the fix, green: 35 passed. Full suite: 324 passed, 15 skipped; ruff clean. Real repo through the production wrapper with no key: blocked, exit 1.
