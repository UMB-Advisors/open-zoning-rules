import os
import subprocess
from pathlib import Path

import pytest
from ozr.fingerprints import digest

HOOK = Path(__file__).resolve().parents[1] / ".githooks" / "pre-push"
PIPELINE = str(Path(__file__).resolve().parents[1] / "pipeline")
TERM = "Acme Widgets"


def clean_env() -> dict[str, str]:
    """No inherited GIT_* variables, global or system config, or key: tests see only their own repos."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") and k != "FINGERPRINT_KEY"}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
    return env


def git(path, *args) -> str:
    return subprocess.run(
        ["git", "-C", str(path), *args], check=True, capture_output=True, text=True, env=clean_env()
    ).stdout


def commit(work, path: str, content: str, message: str) -> None:
    (work / path).parent.mkdir(parents=True, exist_ok=True)
    (work / path).write_text(content)
    git(work, "add", path)
    git(work, "commit", "-qm", message)


@pytest.fixture
def repo(tmp_path):
    remote = tmp_path / "remote.git"
    work = tmp_path / "work"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True, env=clean_env())
    subprocess.run(["git", "init", "-q", "-b", "main", str(work)], check=True, env=clean_env())
    git(work, "config", "user.email", "t@example.org")
    git(work, "config", "user.name", "t")
    git(work, "config", "core.hooksPath", str(HOOK.parent))
    git(work, "remote", "add", "origin", str(remote))
    commit(work, "policy/fingerprints.txt", digest(TERM, "k") + "\n", "policy")
    commit(work, "sample.txt", "ordinary content\n", "init")
    return work


def push(work, key: str | None, *refs: str, to: str = "origin", verify: bool = True):
    env = clean_env()
    env.update(OZR_PIPELINE=PIPELINE)  # the production path: plain python3 plus pipeline/
    if key is not None:
        env["FINGERPRINT_KEY"] = key
    flags = [] if verify else ["--no-verify"]
    result = subprocess.run(
        ["git", "-C", str(work), "push", *flags, to, *(refs or ("main",))], capture_output=True, text=True, env=env
    )
    result.out = result.stdout + result.stderr
    return result


def remote_has(work, ref: str) -> bool:
    return bool(git(work, "ls-remote", "origin", ref).strip())


def blocked(result) -> bool:
    return result.returncode != 0 and "fingerprint" in result.out.lower() and TERM not in result.out


def test_clean_push_with_key_passes(repo) -> None:
    result = push(repo, "k")
    assert result.returncode == 0, result.out
    assert "fingerprints ok" in result.out
    assert remote_has(repo, "refs/heads/main")


def test_push_without_key_is_blocked(repo) -> None:
    result = push(repo, None)
    assert result.returncode != 0
    assert "FINGERPRINT_KEY" in result.out
    assert not remote_has(repo, "refs/heads/main")


def test_fingerprint_in_a_file_blocks_the_push(repo) -> None:
    commit(repo, "sample.txt", f"we met {TERM}\n", "add a term")
    result = push(repo, "k")
    assert blocked(result), result.out
    assert "sample.txt" in result.out
    assert not remote_has(repo, "refs/heads/main")


def test_fingerprint_in_a_commit_message_blocks_the_push(repo) -> None:
    commit(repo, "sample.txt", "still ordinary\n", "notes from acme-widgets call")
    result = push(repo, "k")
    assert blocked(result), result.out
    assert "message" in result.out


def test_scans_the_pushed_commit_not_the_checkout(repo) -> None:
    git(repo, "switch", "-qc", "leak")
    commit(repo, "new/secret.txt", f"{TERM}\n", "leak")
    git(repo, "switch", "-q", "main")
    result = push(repo, "k", "leak")
    assert blocked(result), result.out
    assert "secret.txt" in result.out


def test_term_added_then_removed_before_the_tip_blocks_the_push(repo) -> None:
    commit(repo, "notes.txt", f"{TERM}\n", "notes")
    commit(repo, "notes.txt", "nothing here\n", "tidy notes")
    result = push(repo, "k")
    assert blocked(result), result.out
    assert "writes notes.txt" in result.out


def test_new_branch_after_main_is_on_the_remote(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "switch", "-qc", "feature")
    commit(repo, "f.txt", f"{TERM}\n", "feature")
    result = push(repo, "k", "feature")
    assert blocked(result), result.out


def test_incremental_push_scans_only_new_commits_and_passes_clean(repo) -> None:
    assert push(repo, "k").returncode == 0
    commit(repo, "sample.txt", "more ordinary content\n", "more")
    result = push(repo, "k")
    assert result.returncode == 0, result.out


def test_multi_ref_push_scans_every_ref(repo) -> None:
    git(repo, "switch", "-qc", "leak")
    commit(repo, "x.txt", f"{TERM}\n", "leak")
    git(repo, "switch", "-q", "main")
    result = push(repo, "k", "main", "leak")
    assert blocked(result), result.out
    assert not remote_has(repo, "refs/heads/main")


def test_annotated_tag_message_blocks_the_push(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "tag", "-a", "v1", "-m", f"release for {TERM}")
    result = push(repo, "k", "v1")
    assert blocked(result), result.out
    assert "tag message" in result.out


def test_branch_that_empties_the_policy_is_still_checked(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "switch", "-qc", "nopolicy")
    (repo / "policy" / "fingerprints.txt").write_text("# none\n")
    git(repo, "commit", "-qam", "drop policy")
    commit(repo, "y.txt", f"{TERM}\n", "leak")
    git(repo, "switch", "-q", "main")
    result = push(repo, "k", "nopolicy")
    assert blocked(result), result.out


def test_deleting_a_remote_branch_is_allowed(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "switch", "-qc", "old")
    assert push(repo, "k", "old").returncode == 0
    result = push(repo, None, ":old")
    assert result.returncode == 0, result.out


def test_repo_without_fingerprints_needs_no_key(tmp_path) -> None:
    remote, work = tmp_path / "r.git", tmp_path / "w"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True, env=clean_env())
    subprocess.run(["git", "init", "-q", "-b", "main", str(work)], check=True, env=clean_env())
    for args in (
        ("config", "user.email", "t@example.org"),
        ("config", "user.name", "t"),
        ("config", "core.hooksPath", str(HOOK.parent)),
        ("remote", "add", "origin", str(remote)),
    ):
        git(work, *args)
    commit(work, "a.txt", "a\n", "a")
    result = push(work, None)
    assert result.returncode == 0, result.out


# Gemini review round 2


def test_added_line_starting_with_plus_plus_is_scanned(repo) -> None:
    commit(repo, "notes.md", f"++ {TERM}\n", "notes")
    commit(repo, "notes.md", "nothing\n", "tidy")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_carriage_return_inside_an_added_line_is_scanned(repo) -> None:
    (repo / "cr.txt").write_bytes(f"header\r{TERM}\n".encode())
    git(repo, "add", "cr.txt")
    git(repo, "commit", "-qm", "cr")
    commit(repo, "cr.txt", "nothing\n", "tidy")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_path_containing_a_term_blocks_without_printing_it(repo) -> None:
    git(repo, "mv", "sample.txt", "acme-widgets.txt")
    git(repo, "commit", "-qm", "rename")
    result = push(repo, "k")
    assert blocked(result), result.out
    assert "acme-widgets" not in result.out


def test_nested_annotated_tag_messages_are_scanned(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "tag", "-a", "inner", "-m", f"for {TERM}")
    git(repo, "tag", "-a", "outer", "inner", "-m", "v1")
    result = push(repo, "k", "outer")
    assert blocked(result), result.out


def test_author_email_is_scanned(repo) -> None:
    (repo / "sample.txt").write_text("ordinary\n")
    git(repo, "commit", "-qam", "clean", "--author", "Jane <jane@acme-widgets.example>")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_term_wrapped_across_a_line_break_is_scanned(repo) -> None:
    commit(repo, "sample.txt", "ordinary\n", "we met Acme\nWidgets yesterday")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_branch_without_policy_pushed_from_itself_to_a_url_is_still_checked(repo, tmp_path) -> None:
    git(repo, "switch", "-qc", "nopolicy")
    git(repo, "rm", "-q", "policy/fingerprints.txt")
    git(repo, "commit", "-qm", "drop policy")
    commit(repo, "y.txt", f"{TERM}\n", "leak")
    other = tmp_path / "other.git"
    subprocess.run(["git", "init", "-q", "--bare", str(other)], check=True, env=clean_env())
    result = push(repo, "k", "nopolicy", to=str(other))
    assert blocked(result), result.out


def test_commits_already_on_the_remote_are_not_rescanned(repo) -> None:
    commit(repo, "notes.txt", f"{TERM}\n", "old leak")
    commit(repo, "notes.txt", "nothing\n", "tidy")
    assert push(repo, "k", verify=False).returncode == 0  # seeded past the hook
    commit(repo, "sample.txt", "more ordinary\n", "more")
    result = push(repo, "k")
    assert result.returncode == 0, result.out


# Gemini review round 3


def test_term_formed_across_an_existing_and_a_new_line_is_scanned(repo) -> None:
    commit(repo, "notes.txt", "Acme\n", "start")
    commit(repo, "notes.txt", "Acme\nWidgets\n", "append")
    git(repo, "rm", "-q", "notes.txt")
    git(repo, "commit", "-qm", "drop")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_term_exposed_by_a_deletion_is_scanned(repo) -> None:
    commit(repo, "notes.txt", "Acme\nplaceholder\nWidgets\n", "start")
    commit(repo, "notes.txt", "Acme\nWidgets\n", "delete a line")
    git(repo, "rm", "-q", "notes.txt")
    git(repo, "commit", "-qm", "drop")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_path_added_then_removed_before_the_tip_is_scanned(repo) -> None:
    commit(repo, "docs/acme-widgets/keep.txt", "x\n", "add")
    git(repo, "rm", "-q", "-r", "docs")
    git(repo, "commit", "-qm", "drop")
    result = push(repo, "k")
    assert blocked(result), result.out
    assert "acme-widgets" not in result.out


def test_ref_name_with_a_term_is_blocked_and_not_printed(repo) -> None:
    assert push(repo, "k").returncode == 0
    git(repo, "branch", "acme-widgets-notes")
    result = push(repo, "k", "acme-widgets-notes")
    assert result.returncode != 0
    assert "acme-widgets" not in result.out.split("To ")[0]


def test_submodule_entry_does_not_crash_a_clean_push(repo) -> None:
    git(repo, "update-index", "--add", "--cacheinfo", f"160000,{'1' * 40},vendor/lib")
    git(repo, "commit", "-qm", "submodule")
    result = push(repo, "k")
    assert result.returncode == 0, result.out


def test_symlinked_policy_blocks_the_push(repo) -> None:
    (repo / "policy" / "fingerprints.txt").unlink()
    (repo / "policy" / "fingerprints.txt").symlink_to("elsewhere.txt")
    git(repo, "add", "policy/fingerprints.txt")
    git(repo, "commit", "-qm", "symlink policy")
    result = push(repo, "k")
    assert result.returncode != 0
    assert "regular file" in result.out


def test_unfetched_remote_without_local_policy_blocks(repo, tmp_path) -> None:
    assert push(repo, "k").returncode == 0
    fresh = tmp_path / "fresh"
    subprocess.run(["git", "init", "-q", "-b", "side", str(fresh)], check=True, env=clean_env())
    for args in (
        ("config", "user.email", "t@example.org"),
        ("config", "user.name", "t"),
        ("config", "core.hooksPath", str(HOOK.parent)),
        ("remote", "add", "origin", str(tmp_path / "remote.git")),
    ):
        git(fresh, *args)
    commit(fresh, "z.txt", f"{TERM}\n", "leak")
    result = push(fresh, "k", "side")
    assert result.returncode != 0
    assert "git fetch" in result.out


def test_key_reference_that_is_not_op_blocks(repo) -> None:
    git(repo, "config", "ozr.fingerprintKeyRef", "file:///tmp/key")
    result = push(repo, None)
    assert result.returncode != 0
    assert "op://" in result.out


# Gemini review round 4


def clone(src_remote, dest) -> None:
    subprocess.run(["git", "clone", "-q", "-b", "main", str(src_remote), str(dest)], check=True, env=clean_env())
    for args in (
        ("config", "user.email", "t@example.org"),
        ("config", "user.name", "t"),
        ("config", "core.hooksPath", str(HOOK.parent)),
    ):
        git(dest, *args)


def test_stale_local_policy_with_unfetched_remote_main_blocks(repo, tmp_path) -> None:
    assert push(repo, "k").returncode == 0
    other = tmp_path / "other"
    clone(tmp_path / "remote.git", other)
    commit(other, "policy/fingerprints.txt", digest(TERM, "k") + "\n" + digest("Beta Corp", "k") + "\n", "add B")
    assert push(other, "k").returncode == 0
    git(repo, "switch", "-qc", "b")
    commit(repo, "b.txt", "met Beta Corp\n", "leak B")
    result = push(repo, "k", "b")
    assert result.returncode != 0
    assert "git fetch" in result.out


def test_unfetched_pull_refs_do_not_block(repo, tmp_path) -> None:
    assert push(repo, "k").returncode == 0
    other = tmp_path / "other"
    clone(tmp_path / "remote.git", other)
    git(other, "switch", "-qc", "pr")
    commit(other, "p.txt", "ordinary\n", "pr")
    assert push(other, "k", "pr:refs/pull/1/head").returncode == 0
    commit(repo, "sample.txt", "more ordinary\n", "more")
    result = push(repo, "k")
    assert result.returncode == 0, result.out


def test_symlink_target_with_a_term_is_scanned(repo) -> None:
    (repo / "ref").symlink_to("private/acme-widgets/notes.md")
    git(repo, "add", "ref")
    git(repo, "commit", "-qm", "link")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_latin1_text_file_is_scanned(repo) -> None:
    (repo / "latin1.txt").write_bytes("§ 3.1 ".encode("latin-1") + TERM.encode() + b"\n")
    git(repo, "add", "latin1.txt")
    git(repo, "commit", "-qm", "latin1")
    result = push(repo, "k")
    assert blocked(result), result.out


# Gemini review round 5


def test_utf8_file_with_a_stray_nul_is_scanned(repo) -> None:
    (repo / "ocr.txt").write_bytes(b"page 1\x00" + TERM.encode() + b"\n")
    git(repo, "add", "ocr.txt")
    git(repo, "commit", "-qm", "ocr")
    result = push(repo, "k")
    assert blocked(result), result.out


def test_utf16_text_file_is_scanned(repo) -> None:
    (repo / "export.txt").write_bytes(f"notes {TERM}\r\n".encode("utf-16"))
    git(repo, "add", "export.txt")
    git(repo, "commit", "-qm", "export")
    result = push(repo, "k")
    assert blocked(result), result.out
