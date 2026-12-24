from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from swearstats.cli import main


class CliTests(unittest.TestCase):
    def test_requires_at_least_one_history(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            status = main(
                [
                    "--claude-history",
                    str(root / "missing-claude"),
                    "--codex-history",
                    str(root / "missing-codex"),
                    "--output",
                    str(root / "report.html"),
                ]
            )
            self.assertEqual(status, 2)
            self.assertFalse((root / "report.html").exists())

    def test_unwritable_output_is_an_error_not_a_traceback(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            history = root / "codex.jsonl"
            history.write_text('{"text":"hello","ts":1725408000}\n', encoding="utf-8")
            status = main(
                [
                    "--claude-history",
                    str(root / "missing-claude"),
                    "--codex-history",
                    str(history),
                    "--output",
                    str(root),
                ]
            )
            self.assertEqual(status, 2)


if __name__ == "__main__":
    unittest.main()
