import unittest

import pandas as pd

from kug_checker import KUGChecker


def checker(daily, total):
    result = KUGChecker("unused.xlsx")
    result.data = pd.DataFrame({"Unnamed: 4": [daily] * 42 + [total]})
    return result


class TestHours(unittest.TestCase):
    def test_sum_row_is_not_a_day(self):
        self.assertFalse(checker(8, 136).check_hours_exceed_10())
        self.assertTrue(checker(10.5, 136).check_hours_exceed_10())

    def test_sum(self):
        self.assertTrue(checker(8, 135.99999999999997).check_sum_of_hours())
        for wrong in (135, None, "text"):
            self.assertFalse(checker(8, wrong).check_sum_of_hours())


if __name__ == "__main__":
    unittest.main()
