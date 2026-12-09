"""Calibration of the v7c Rust tasks (rule 1 of ollamaClaudeCode_v7_qwen4_35b_a3b/plan.md), kept as a regression test.

For each task: the reference solution must be green and score 14/14; the untouched crate must be red and
score at most 40%. A change to a task, its hidden checks, or its scorer that breaks this fails here."""
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures"
TASKS = ["rsexpr", "rspool", "rsini"]
needs_cargo = pytest.mark.skipif(shutil.which("cargo") is None, reason="no cargo")


def score(task, tree):
    out = subprocess.run([sys.executable, str(FIX / f"{task}-hidden" / "score.py"), str(tree)],
                         capture_output=True, text=True, timeout=900).stdout.split()
    green = int(out[0].split("=")[1])
    k, n = map(int, out[-1].split("/"))
    return green, k, n


@needs_cargo
@pytest.mark.parametrize("task", TASKS)
def test_calibration(task, tmp_path):
    ref, raw = tmp_path / "ref", tmp_path / "raw"
    shutil.copytree(FIX / task, ref)
    shutil.copytree(FIX / task, raw)
    shutil.copytree(FIX / f"{task}-solution", ref, dirs_exist_ok=True)
    assert score(task, ref) == (1, 14, 14), f"{task} reference"
    g, k, n = score(task, raw)
    assert g == 0 and k / n <= 0.40, f"{task} untouched: green={g} {k}/{n}"


@pytest.mark.parametrize("task", TASKS)
def test_task_files(task):
    assert (FIX / f"{task}.prompt").read_text().startswith("The Rust crate")
    assert "target/" in (FIX / task / ".gitignore").read_text()
    assert (FIX / f"{task}-hidden" / "score.py").read_text() == (FIX / "rsexpr-hidden" / "score.py").read_text()
