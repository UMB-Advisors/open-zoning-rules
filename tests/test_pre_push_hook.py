import os
import subprocess
import sys
from pathlib import Path

import pytest
from ozr.fingerprints import digest

HOOK = Path(__file__).resolve().parents[1] / ".githooks" / "pre-push"
PIPELINE = str(Path(__file__).resolve().parents[1] / "pipeline")


def git(path, *args) -> str:
    return subprocess.run(["git", "-C", str(path), *args], check=True, capture_output=True, text=True).stdout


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
    (work / "policy").mkdir()
    (work / "policy" / "fingerprints.txt").write_text(digest("Acme Widgets", "k") + "\n")
    (work / "sample.txt").write_text("ordinary content\n")
    git(work, "add", ".")
    git(work, "commit", "-qm", "init")
    return work


def push(work, key: str | None, ref: str = "main"):
    env = {k: v for k, v in os.environ.items() if k != "FINGERPRINT_KEY"}
    env["OZR_PY"] = sys.executable
    env["PYTHONPATH"] = PIPELINE
    if key is not None:
        env["FINGERPRINT_KEY"] = key
    return subprocess.run(
        ["git", "-C", str(work), "push", "-q", "origin", ref], capture_output=True, text=True, env=env
    )


def test_clean_push_with_key_passes(repo) -> None:
    result = push(repo, "k")
    assert result.returncode == 0, result.stderr


def test_push_without_key_is_blocked(repo) -> None:
    result = push(repo, None)
    assert result.returncode != 0
    assert "FINGERPRINT_KEY" in result.stderr


def test_fingerprint_in_a_file_blocks_the_push(repo) -> None:
    (repo / "sample.txt").write_text("we met Acme Widgets\n")
    git(repo, "commit", "-qam", "add a term")
    result = push(repo, "k")
    assert result.returncode != 0
    assert "sample.txt:1: fingerprint hit" in result.stdout + result.stderr
    assert "Acme Widgets" not in result.stdout + result.stderr


def test_fingerprint_in_a_commit_message_blocks_the_push(repo) -> None:
    (repo / "sample.txt").write_text("still ordinary\n")
    git(repo, "commit", "-qam", "notes from acme-widgets call")
    result = push(repo, "k")
    assert result.returncode != 0
    assert "commit message" in result.stdout + result.stderr


def test_scans_the_pushed_commit_not_the_checkout(repo) -> None:
    git(repo, "switch", "-qc", "leak")
    (repo / "sample.txt").write_text("Acme Widgets\n")
    git(repo, "commit", "-qam", "leak")
    git(repo, "switch", "-q", "main")
    result = push(repo, "k", "leak")
    assert result.returncode != 0
    assert "sample.txt:1: fingerprint hit" in result.stdout + result.stderr
