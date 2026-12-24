import unittest

from main import _tokenize_license_expr


class TestTokenize(unittest.TestCase):
    def test_expressions(self):
        cases = {
            "GPL-3.0-or-later": ("GPL-3.0-or-later",),
            "MIT OR Apache-2.0": ("MIT", "Apache-2.0"),
            "MIT and BSD-3-Clause": ("MIT", "BSD-3-Clause"),
            "MIT & GPL-2.0-or-later": ("MIT", "GPL-2.0-or-later"),
            "GPL-2.0+ | PD": ("GPL-2.0", "PD"),
        }
        for expression, tokens in cases.items():
            self.assertEqual(_tokenize_license_expr(expression), tokens, expression)


if __name__ == "__main__":
    unittest.main()
