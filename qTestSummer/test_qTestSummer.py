# Run with: python3 -m unittest (in this directory)
import contextlib
import io
import unittest

from qTestSummer import process_input


class ProcessInputTest(unittest.TestCase):
    def test_sums_only_totals_lines(self):
        data = ("Totals: 5 passed, 0 failed, 1 skipped, 0 blacklisted, 12ms\n"
                "run2.log:Totals: 3 passed, 1 failed, 0 skipped, 2 blacklisted, 30ms\n"
                "1 2 3 4 5\n")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            process_input(data)
        self.assertEqual(out.getvalue(),
                         "Totals: 8 passed, 1 failed, 1 skipped, 2 blacklisted, 42ms\n")

    def test_no_totals_line_fails(self):
        with self.assertRaises(SystemExit):
            process_input("")


if __name__ == "__main__":
    unittest.main()
