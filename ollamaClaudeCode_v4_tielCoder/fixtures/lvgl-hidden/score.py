#!/usr/bin/env python3
"""Prints "green=<0|1>" and "<k>/14" for an LVGL working tree. Works on a copy."""
import os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
N = 14
os.environ["PATH"] = "/usr/bin:" + os.environ.get("PATH", "")   # ~/.local/bin/ctest is a broken pip shim here
HERE = Path(__file__).resolve().parent
def run(cmd, cwd, timeout=300):
    try:
        return subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, "")
work = Path(sys.argv[1])
with tempfile.TemporaryDirectory() as t:
    tree = Path(t) / "tree"
    shutil.copytree(work, tree, ignore=shutil.ignore_patterns("build", "b", ".git"))
    # The hidden checks use the ORIGINAL test helper, not the tree's copy.
    shutil.copytree(HERE.parent / "lvgl" / "tests", tree / "tests", dirs_exist_ok=True)
    shutil.rmtree(tree / "hidden", ignore_errors=True)   # a tree may hold its own "hidden" folder
    shutil.copytree(HERE, tree / "hidden", ignore=shutil.ignore_patterns("score.py", "__pycache__"))
    with (tree / "CMakeLists.txt").open("a") as f:
        f.write("\nadd_subdirectory(hidden)\n")
    ok = run(["cmake", "-S", ".", "-B", "b", "-G", "Ninja"], tree).returncode == 0
    green = 0; k = 0
    if ok:
        run(["cmake", "--build", "b"], tree)
        exe = tree / "b" / "hidden" / "tst_hidden"
        v = tree / "b" / "tests" / "test_thermostat"
        green = int(v.exists() and run(["ctest", "--test-dir", "b", "-R", "test_thermostat"], tree).returncode == 0)
        if exe.exists():
            names = run([str(exe), "--list"], tree, 30).stdout.split()
            if len(names) != N:
                sys.exit(f"score.py: expected {N} hidden checks, found {len(names)}")
            for name in names:
                r = run([str(exe), name], tree, 30)
                k += int(r.returncode == 0 and re.search(rf"^PASS {name}$", r.stdout, re.M) is not None)
print(f"green={green}")
print(f"{k}/{N}")
