# Run with: python3 -m unittest (in this directory)
import contextlib
import io
import unittest
from unittest import mock

import main


def run(data):
    out, err = io.StringIO(), io.StringIO()
    with mock.patch.object(main, "TARGET_NAMES", ["Alpha", "Beta", "Gamma"]), \
         mock.patch("sys.argv", ["main.py", data]), \
         contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        main.main()
    return out.getvalue(), err.getvalue()


class MainTest(unittest.TestCase):
    def test_limits_and_bad_value(self):
        out, err = run("D\nAlpha\n8\n0\n0\nD\nBeta\n-9\n0\n0\nD\nGamma\n7,5\n0\n0\n")
        outside, within = out.split("Within")
        self.assertIn("Beta: -9h", outside)
        self.assertIn("Alpha: 8h", within)
        self.assertIn("Gamma", err)

    def test_empty_input_fails(self):
        with self.assertRaises(SystemExit):
            run("")


if __name__ == "__main__":
    unittest.main()
