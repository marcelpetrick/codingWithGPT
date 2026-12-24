import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().with_name("versionIncrementer.py")


class LineEndingTest(unittest.TestCase):
    def test_bumps_patch_and_keeps_line_endings(self):
        for newline in (b"\n", b"\r\n"):
            with self.subTest(newline=newline), tempfile.TemporaryDirectory() as directory:
                def git(*args):
                    subprocess.run(["git", "-c", "user.name=test", "-c", "user.email=test@example.invalid",
                                    "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", *args],
                                   cwd=directory, check=True, capture_output=True)

                project = Path(directory, "MPT.pro")
                project.write_bytes(newline.join([b"QT += core", b"VERSION = 1.4.2 # app", b"CONFIG += qt"]))
                git("init", "-b", "development")
                git("add", "MPT.pro")
                git("commit", "-m", "init")

                subprocess.run([sys.executable, str(SCRIPT)], cwd=directory, check=True, capture_output=True)

                self.assertEqual(project.read_bytes(),
                                 newline.join([b"QT += core", b"VERSION = 1.4.3 # app", b"CONFIG += qt"]))


if __name__ == "__main__":
    unittest.main()
