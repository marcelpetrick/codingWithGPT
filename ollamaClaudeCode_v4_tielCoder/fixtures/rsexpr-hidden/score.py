#!/usr/bin/env python3
"""Prints "green=<0|1>" and "<k>/14" for a Rust task working tree (round v7c). Works on a copy.

green: the original visible tests pass (cargo test --test visible).
k: hidden checks (hidden.rs next to this file) that pass. Each check runs alone with a 20 s timeout,
so a deadlock fails one check and does not stop the scorer. A crate that does not build scores 0."""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
N = 14
HERE = Path(__file__).resolve().parent
TASK = HERE.name[:-len("-hidden")]
work = Path(sys.argv[1])
ENV = dict(os.environ, CARGO_NET_OFFLINE="true", RUST_BACKTRACE="0")

def run(args, cwd, timeout):
    try:
        return subprocess.run(args, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                              timeout=timeout, env=ENV)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 124, "", "timeout")

names = re.findall(r"#\[test\]\s*fn\s+(\w+)", (HERE / "hidden.rs").read_text())
assert len(names) == N, "hidden.rs must hold %d tests, has %d" % (N, len(names))
with tempfile.TemporaryDirectory() as t:
    tree = Path(t) / "tree"
    shutil.copytree(work, tree, ignore=shutil.ignore_patterns(".git", "target"))
    shutil.rmtree(tree / "tests", ignore_errors=True)
    shutil.copytree(HERE.parent / TASK / "tests", tree / "tests")       # the original visible tests
    green = int(run(["cargo", "test", "-q", "--test", "visible"], tree, 300).returncode == 0)
    shutil.copy(HERE / "hidden.rs", tree / "tests" / "hidden.rs")
    b = run(["cargo", "test", "--test", "hidden", "--no-run", "--message-format=json"], tree, 300)
    exe = None
    for line in b.stdout.splitlines():
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if m.get("reason") == "compiler-artifact" and m.get("target", {}).get("name") == "hidden" and m.get("executable"):
            exe = m["executable"]
    k = 0
    if b.returncode == 0 and exe:
        for n in names:
            r = run([exe, n, "--exact", "--test-threads=1"], tree, 20)
            k += int(r.returncode == 0 and "1 passed" in r.stdout)
    print("green=%d" % green)
    print("%d/%d" % (k, N))
