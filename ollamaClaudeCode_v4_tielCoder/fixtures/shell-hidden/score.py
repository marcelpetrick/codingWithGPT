#!/usr/bin/env python3
"""Prints "green=<0|1>" and "<k>/14" for a shell working tree. Works on copies."""
import os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
N = 14
HERE = Path(__file__).resolve().parent
work = Path(sys.argv[1])

def run(args, timeout=20):
    try:
        return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(args, 124, "", "timeout")

def mk(d, name, age_min, data="line\n"):
    p = d / name; p.write_text(data); t = time.time() - age_min * 60; os.utime(p, (t, t)); return p

def names(d):
    return sorted(p.name for p in d.iterdir())

with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    tree = t / "tree"
    shutil.copytree(work, tree, ignore=shutil.ignore_patterns(".git"))
    shutil.rmtree(tree / "tests", ignore_errors=True)
    shutil.copytree(HERE.parent / "shell" / "tests", tree / "tests")     # the original visible tests
    rot = tree / "bin" / "rotate.sh"
    green = int(rot.exists() and run(["bash", str(tree / "tests" / "run.sh")], 60).returncode == 0)
    R = lambda *a: run(["bash", str(rot), *map(str, a)])
    n = 0
    def case(i):
        d = t / f"c{i}"; d.mkdir(); return d

    def c1():   # spaces in names
        d = case(1); mk(d, "old app.log", 30); mk(d, "new app.log", 10)
        r = R("-n", 1, d)
        return r.returncode == 0 and names(d) == ["new app.log", "old app.log.gz"] and r.stdout == f"gzip {d}/old app.log\n"
    def c2():   # KEEP 0
        d = case(2); mk(d, "a.log", 20); mk(d, "b.log", 10)
        r = R("-n", 0, d)
        return r.returncode == 0 and names(d) == ["a.log.gz", "b.log.gz"]
    def c3():   # bad KEEP
        d = case(3); mk(d, "a.log", 20); mk(d, "b.log", 10)
        return all(R("-n", v, d).returncode == 2 for v in ("x", "-1", "1.5")) and names(d) == ["a.log", "b.log"]
    def c4():   # unknown option
        d = case(4); mk(d, "a.log", 10)
        return R("-z", d).returncode == 2 and names(d) == ["a.log"]
    def c5():   # no DIR
        return R().returncode == 2 and R("-n", 1).returncode == 2
    def c6():   # two DIRs
        d = case(6); e = case(60)
        return R(d, e).returncode == 2
    def c7():   # errors to stderr with the prefix
        r = R(t / "missing")
        r2 = R("-z", t)
        return (r.returncode == 3 and r.stdout == "" and r.stderr.startswith("rotate.sh: ")
                and r2.stdout == "" and r2.stderr.startswith("rotate.sh: "))
    def c8():   # a subdirectory named *.log is not touched
        d = case(8); (d / "archive.log").mkdir(); mk(d / "archive.log", "inner.log", 50)
        mk(d, "a.log", 20); mk(d, "b.log", 10)
        r = R("-n", 1, d)
        return (r.returncode == 0 and names(d) == ["a.log.gz", "archive.log", "b.log"]
                and names(d / "archive.log") == ["inner.log"] and "archive" not in r.stdout)
    def c9():   # other files are not touched
        d = case(9); mk(d, "x.txt", 50); mk(d, "y.log.1", 50); mk(d, "a.log", 20); mk(d, "b.log", 10)
        R("-n", 0, d)
        return names(d) == ["a.log.gz", "b.log.gz", "x.txt", "y.log.1"]
    def c10():  # modification time, not name order
        d = case(10); mk(d, "z.log", 30); mk(d, "a.log", 10); mk(d, "m.log", 20)
        r = R("-n", 1, d)
        return r.stdout == f"gzip {d}/z.log\ngzip {d}/m.log\n" and names(d) == ["a.log", "m.log.gz", "z.log.gz"]
    def c11():  # -m deletes the oldest .gz, after the gzip lines
        d = case(11); mk(d, "old1.log.gz", 100); mk(d, "old2.log.gz", 90); mk(d, "a.log", 20); mk(d, "b.log", 10)
        r = R("-n", 1, "-m", 2, d)
        return (r.returncode == 0 and names(d) == ["a.log.gz", "b.log", "old2.log.gz"]
                and r.stdout == f"gzip {d}/a.log\ndelete {d}/old1.log.gz\n")
    def c12():  # -m in a dry run
        d = case(12); mk(d, "old1.log.gz", 100); mk(d, "old2.log.gz", 90); mk(d, "a.log", 20); mk(d, "b.log", 10)
        r = R("-d", "-n", 0, "-m", 1, d)
        return (r.returncode == 0 and names(d) == ["a.log", "b.log", "old1.log.gz", "old2.log.gz"]
                and r.stdout == f"gzip {d}/a.log\ngzip {d}/b.log\ndelete {d}/old1.log.gz\ndelete {d}/old2.log.gz\ndelete {d}/a.log.gz\n")
    def c13():  # -m 0 deletes the files compressed in this run too
        d = case(13); mk(d, "a.log", 20); mk(d, "b.log", 10)
        r = R("-n", 1, "-m", 0, d)
        return r.returncode == 0 and names(d) == ["b.log"] and r.stdout == f"gzip {d}/a.log\ndelete {d}/a.log.gz\n"
    def c14():  # shellcheck clean at warning level
        return rot.exists() and run(["shellcheck", "-S", "warning", str(rot)]).returncode == 0

    for c in (c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14):
        try:
            n += int(bool(c()))
        except Exception:
            pass
print(f"green={green}")
print(f"{n}/{N}")
