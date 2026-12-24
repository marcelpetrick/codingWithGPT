import os
import tempfile
import unittest

from copyrightChecker import leProgramme


class TestCopyrightChecker(unittest.TestCase):
    def setUp(self):
        self.test_dir = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.test_dir.cleanup()

    def run_on(self, name, content):
        path = os.path.join(self.test_dir.name, name)
        with open(path, 'wb') as f:
            f.write(content)
        self.assertEqual(leProgramme([self.test_dir.name]), 0)
        with open(path, 'rb') as f:
            return f.read()

    def test_keeps_bom_and_crlf(self):
        result = self.run_on('a.cpp', b'\xef\xbb\xbfint a;\r\n')
        self.assertTrue(result.startswith(b'\xef\xbb\xbf/**\r\n'))
        self.assertTrue(result.endswith(b' */\r\nint a;\r\n'))
        self.assertEqual(result.count(b'\n'), result.count(b'\r\n'))

    def test_other_year_gets_no_second_header(self):
        content = b'// Copyright (C) 2024 Data Modul AG\nint a;\n'
        self.assertEqual(self.run_on('a.h', content), content)


if __name__ == '__main__':
    unittest.main()
