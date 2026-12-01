import os
import subprocess
import sys
from pathlib import Path

import pytest
from ozr.fingerprints import digest

HOOK = Path(__file__).resolve().parents[1] / ".githooks" / "pre-push"
PIPELINE = str(Path(__file__).resolve().parents[1] / "pipeline")
TERM = "Acme Widgets"


def git(path, *args) -> str:
    return subprocess.run(["git", "-C", str(path), *args], check=True, capture_output=True, text=True).stdout


def commit(work, path: str, content: str, message: str) -> None:
    (work / path).parent.mkdir(parents=True, exist_ok=True)
    (work / path).write_text(content)
    git(work, "add", path)
    git(work, "commit", "-qm", message)


@pytest.fixture
def repo(tmp_path):
    remote = tmp_path / "remote.git"
    work = tmp_path / "work"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
    subprocess.run(["git", "init", "-q", "-b", "main", str(work)], check=True)
    git(work, "config", "user.email", "t@example.org")
    git(work, "config", "user.name", "t")
    git(work, "config", "core.hooksPath", str(HOOK.parent))
    git(work, "remote", "add", "origin", str(remote))
    commit(work, "policy/fingerprints.txt", digest(TERM, "k") + "\n", "policy")
    commit(work, "sample.txt", "ordinary content\n", "init")
    return work


def push(work, key: str | None, *refs: str):
    env = {k: v for k, v in os.environ.items() if k != "FINGERPRINT_KEY"}
    env.update(OZR_PY=sys.executable, PYTHONPATH=PIPELINE, GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
    if key is not None:
        env["FINGERPRINT_KEY"] = key
    result = subprocess.run(
        ["git", "-C", str(work), "push", "origin", *(refs or ("main",))], capture_output=True, text=True, env=env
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
    assert "adds notes.txt" in result.out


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
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True)
    subprocess.run(["git", "init", "-q", "-b", "main", str(work)], check=True)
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
