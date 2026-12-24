import os
import tempfile
import unittest

from copyrightFixer import CopyrightUpdater


class TestCopyrightUpdater(unittest.TestCase):
    def test_changes_the_phrase_only(self):
        with tempfile.TemporaryDirectory() as test_dir:
            bad = os.path.join(test_dir, 'bad.cpp')
            good = os.path.join(test_dir, 'good.cpp')
            with open(bad, 'wb') as f:
                f.write(b'\xff\n')
            with open(good, 'wb') as f:
                f.write(b'// Copyright (C) 2023 Data Modul AG, ticket 2023\r\nint a;\r\n')
            updater = CopyrightUpdater(test_dir)
            updater.process_directory()
            self.assertTrue(updater.failed)
            with open(good, 'rb') as f:
                self.assertEqual(f.read(), b'// Copyright (C) 2024 Data Modul AG, ticket 2023\r\nint a;\r\n')


if __name__ == '__main__':
    unittest.main()
