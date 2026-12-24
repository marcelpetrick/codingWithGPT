"""Tests for the file cleanup in logHandler.py. Run: python3 -m unittest"""

import contextlib
import io
import os
import tempfile
import unittest
from unittest import mock

from logHandler import OutputFileManager


class CleanupTest(unittest.TestCase):
    def setUp(self):
        previous = os.getcwd()
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.addCleanup(os.chdir, previous)
        os.chdir(directory.name)

    def test_deletes_only_the_oldest_timestamped_files(self):
        foreign = ["app.log", "fake_data.log", "20240101-000000-copy.log"]
        own = ["20240101-000000.log", "20240102-000000.log", "20240103-000000.log"]
        for name in foreign + own:
            open(name, "w").close()

        OutputFileManager(1, 2).cleanup_old_files()

        self.assertEqual(sorted(os.listdir()), sorted(foreign + own[1:]))

    def test_write_keeps_the_new_file(self):
        open("app.log", "w").close()
        manager = OutputFileManager(1, 1)

        with contextlib.redirect_stdout(io.StringIO()):
            manager.write_output("line\n")
        manager.file_handler.current_file.close()

        names = os.listdir()
        self.assertEqual(len(names), 2)
        self.assertIn("app.log", names)

    def test_a_full_file_is_not_reused_within_the_same_second(self):
        manager = OutputFileManager(1, 2)
        line = "x" * (1024 * 1024 + 1)

        with mock.patch("time.strftime", return_value="20240101-000000"), \
                contextlib.redirect_stdout(io.StringIO()):
            for _ in range(4):
                manager.write_output(line)
        manager.file_handler.current_file.close()

        self.assertEqual(sorted(os.listdir()), ["20240101-000000_0002.log", "20240101-000000_0003.log"])


if __name__ == "__main__":
    unittest.main()
