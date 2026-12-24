import os
import tempfile
import unittest

from convertTextfileForLLama2Input import add_backslash_to_lines_inplace


class TestConvert(unittest.TestCase):
    def setUp(self):
        self.test_dir = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.test_dir.name, 'input.md')
        with open(self.path, 'w') as f:
            f.write('Slide 1:\n    First point\n')

    def tearDown(self):
        self.test_dir.cleanup()

    def read(self, path):
        with open(path) as f:
            return f.read()

    def test_second_run_keeps_backup(self):
        self.assertTrue(add_backslash_to_lines_inplace(self.path))
        self.assertEqual(self.read(self.path), 'Slide 1: \\\nFirst point \\\n')
        self.assertFalse(add_backslash_to_lines_inplace(self.path))
        self.assertEqual(self.read(self.path + '.bak'), 'Slide 1:\n    First point\n')

    def test_missing_file(self):
        self.assertFalse(add_backslash_to_lines_inplace(self.path + '.missing'))


if __name__ == '__main__':
    unittest.main()
