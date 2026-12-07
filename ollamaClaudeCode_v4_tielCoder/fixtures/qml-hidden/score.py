#!/usr/bin/env python3
"""Prints "green=<0|1>" and "<k>/14" for a QML working tree. Works on a copy."""
import re, shutil, subprocess, sys, tempfile
from pathlib import Path
N = 14
HERE = Path(__file__).resolve().parent
RUNNER = "/usr/lib/qt6/bin/qmltestrunner"
work = Path(sys.argv[1])

def run(args, cwd, timeout=120):
    try:
        return subprocess.run(args, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                              timeout=timeout, env={"QT_QPA_PLATFORM": "offscreen", "PATH": "/usr/bin:/bin", "HOME": "/tmp"})
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 124, "")

with tempfile.TemporaryDirectory() as t:
    tree = Path(t) / "tree"
    shutil.copytree(work, tree, ignore=shutil.ignore_patterns(".git", "build"))
    shutil.rmtree(tree / "tests", ignore_errors=True)
    shutil.copytree(HERE.parent / "qml" / "tests", tree / "tests")      # the original visible tests
    v = run([RUNNER, "-import", "qml", "-input", "tests"], tree)
    green = int(v.returncode == 0 and re.search(r"^Totals: \d+ passed, 0 failed", v.stdout, re.M) is not None)
    hdir = Path(t) / "hidden"; hdir.mkdir()
    shutil.copy(HERE / "tst_hidden.qml", hdir)
    h = run([RUNNER, "-import", str(tree / "qml"), "-input", str(hdir)], tree)
    names = set(re.findall(r"^PASS\s*:\s*\S*Hidden::(test_\d\d_\w+)\(\)", h.stdout, re.M))
print(f"green={green}")
print(f"{len(names)}/{N}")
