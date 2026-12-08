"""Calibration of the v7b tasks (rule 1 of ROUND_2026-12-07b.md), kept as a regression test.

For each task: the reference solution must be green and score 14/14; the untouched task must be red
and score at most 40%. A change to a task, its hidden checks, or its scorer that breaks this fails here."""
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures"
LVGL_LIB = Path.home() / ".cache/v7b-lvgl/build/liblvgl.a"
QT6_RUNNER = Path("/usr/lib/qt6/bin/qmltestrunner")


def solution_overlay(task, tree):
    """Copies the files of fixtures/<task>-solution over the tree, keeping the folder layout."""
    sol = FIX / f"{task}-solution"
    for f in sol.rglob("*"):
        if f.is_file():
            dst = tree / f.relative_to(sol)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(f, dst)


def score(task, tree):
    out = subprocess.run([sys.executable, str(FIX / f"{task}-hidden" / "score.py"), str(tree)],
                         capture_output=True, text=True, timeout=900).stdout.split()
    green = int(out[0].split("=")[1])
    k, n = map(int, out[-1].split("/"))
    return green, k, n


NEEDS = {
    "lvgl": pytest.mark.skipif(not LVGL_LIB.exists(), reason="prebuilt LVGL missing (fixtures/lvgl-hidden/build-lvgl.sh)"),
    "shell": pytest.mark.skipif(shutil.which("shellcheck") is None, reason="no shellcheck"),
    "qml": pytest.mark.skipif(not QT6_RUNNER.exists(), reason="no Qt 6 qmltestrunner"),
}


@pytest.mark.parametrize("task", [pytest.param(t, marks=m) for t, m in NEEDS.items()])
def test_calibration(task, tmp_path):
    ref, raw = tmp_path / "ref", tmp_path / "raw"
    shutil.copytree(FIX / task, ref)
    shutil.copytree(FIX / task, raw)
    solution_overlay(task, ref)
    g, k, n = score(task, ref)
    assert (g, k, n) == (1, 14, 14), f"{task} reference: green={g} {k}/{n}"
    g, k, n = score(task, raw)
    assert g == 0 and k / n <= 0.40, f"{task} untouched: green={g} {k}/{n}"
