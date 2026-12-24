"""Offline tests: python3 -m unittest test_main. The tests need git and codespell in PATH."""

import contextlib
import io
import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest
from unittest import mock

import main


class TargetDetectionTest(unittest.TestCase):
    def check(self, command, expected):
        self.assertIs(main._codespell_has_explicit_targets(shlex.split(command)), expected, command)

    def test_option_values_are_not_targets(self):
        for command in ("codespell", 'codespell -i 3 -w --interactive 0 --skip="*.json"', "codespell -wi 3",
                        "codespell -i3 -w", "codespell --skip '*.js' -L foo,bar", "codespell -w --"):
            self.check(command, False)

    def test_targets(self):
        for command in ("codespell .", "codespell -w src", "codespell -i 3 src", "codespell -i3 src",
                        "codespell --skip=*.js src", "codespell -w -- src"):
            self.check(command, True)


class RunTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.outside = self.root / "outside.txt"
        self.outside.write_text("demensions\n")
        self.origin = self.root / "origin"
        self.work = self.root / "work"
        self.work.mkdir()
        (self.origin / ".github").mkdir(parents=True)
        for name in ("a.txt", "b c.txt", "-w.txt", "@at.txt", "ü.txt", ".github/hidden.txt", "skip.json"):
            (self.origin / name).write_text("demensions\n")
        (self.origin / "link.txt").symlink_to(self.outside)
        self.git("init", "-q")
        self.git("add", "--all")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
                 "commit", "-q", "-m", "x")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.origin, check=True)

    def run_main(self, *args):
        """Run main() on the local repository. Return the exit code and the kept clones."""
        argv = ["main.py", "repo=github.com/o/r", f"path={self.work}", "jobs=2", *args]
        with mock.patch.object(main, "normalize_repo_url", return_value=self.origin.as_uri()), \
                mock.patch("sys.argv", argv), \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            code = main.main()
        return code, list(self.work.glob("codespell-run-*"))

    def changed(self, clone):
        out = subprocess.run(["git", "diff", "--name-only", "-z"], cwd=clone, check=True,
                             capture_output=True, text=True).stdout
        return sorted(filter(None, out.split("\0")))

    def test_parallel_run_changes_the_same_files_as_a_single_run(self):
        for command in ("codespell -w --skip *.json", "codespell -w --skip *.json ."):
            with self.subTest(command):
                code, clones = self.run_main("keep=1", "chunk_size=2", f"codespell={command}")
                self.assertEqual(code, 0)
                self.assertEqual(self.changed(clones[0]), ["-w.txt", "@at.txt", "a.txt", "b c.txt", "ü.txt"])
                self.assertEqual(self.outside.read_text(), "demensions\n")
                main.shutil.rmtree(clones[0])

    def test_file_name_that_is_not_utf8(self):
        (self.origin / os.fsdecode(b"caf\xe9.txt")).write_text("demensions\n")
        self.git("add", "--all")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
                 "commit", "-q", "-m", "y")
        # Strict UTF-8 streams, as in a terminal: io.StringIO would accept every name.
        out, err = (io.TextIOWrapper(io.BytesIO(), encoding="utf-8") for _ in range(2))
        with mock.patch.object(io, "StringIO", side_effect=[out, err]):
            code, clones = self.run_main("keep=1")
        out.flush()
        self.assertEqual(code, 0, out.buffer.getvalue())
        self.assertEqual((clones[0] / os.fsdecode(b"caf\xe9.txt")).read_text(), "dimensions\n")
        self.assertEqual((clones[0] / "a.txt").read_text(), "dimensions\n")

    def test_clone_is_removed_after_success(self):
        self.assertEqual(self.run_main(), (0, []))

    def test_keep_on_error(self):
        for command in ("codespell --bogus", "codespell --bogus .", "wrong"):
            with self.subTest(command):
                code, clones = self.run_main("keep_on_error=0", f"codespell={command}")
                self.assertEqual((code, clones), (1, []))
                code, clones = self.run_main(f"codespell={command}")
                self.assertEqual((code, len(clones)), (1, 1))
                main.shutil.rmtree(clones[0])

    def test_failed_clone_leaves_no_directory(self):
        self.assertEqual(self.run_main("branch=missing"), (1, []))


if __name__ == "__main__":
    unittest.main()
