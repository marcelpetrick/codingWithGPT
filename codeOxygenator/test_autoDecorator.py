import os
import tempfile
import unittest
from unittest import mock

import requests

from autoDecorator import AutoDecorator


class AutoDecoratorTest(unittest.TestCase):
    """The API is mocked: nothing is sent."""

    def decorate(self, finish_reason, error=None):
        response = mock.Mock()
        response.json.return_value = {"choices": [
            {"finish_reason": finish_reason, "message": {"content": "new"}}]}
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, "file.h")
            with open(path, "w", encoding="utf-8") as file:
                file.write("old")
            with mock.patch.dict(os.environ, {"OPENAI_API_KEY": "dummy"}), \
                    mock.patch("autoDecorator.requests.post", return_value=response, side_effect=error):
                result = AutoDecorator().analyze_and_decorate_file(path)
            with open(path, encoding="utf-8") as file:
                return result, file.read()

    def test_complete_reply_replaces_file(self):
        self.assertEqual(self.decorate("stop"), (True, "new"))

    def test_cut_off_reply_keeps_file(self):
        self.assertEqual(self.decorate("length"), (False, "old"))

    def test_failed_request_keeps_file(self):
        error = requests.exceptions.ConnectionError("offline")
        self.assertEqual(self.decorate("stop", error), (False, "old"))


if __name__ == "__main__":
    unittest.main()
