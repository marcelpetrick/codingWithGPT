# Run with: python3 -m unittest (in this directory)
import os
import tempfile
import unittest

from PIL import Image

from redBlackColorConversion import convert_to_red_black_white


class FitTest(unittest.TestCase):
    def test_slightly_landscape_picture_is_not_cropped(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = os.path.join(tmp, "in.png")
            target = os.path.join(tmp, "out.png")
            Image.new("RGB", (1100, 1000), (0, 0, 0)).save(source)
            self.assertTrue(convert_to_red_black_white(source, target))
            with Image.open(target) as result:
                self.assertEqual(result.size, (960, 768))
                # 1100x1000 fits as 844x768: black inside, white bars at the sides
                self.assertEqual(result.getbbox(), (0, 0, 960, 768))
                self.assertEqual(result.getpixel((0, 0)), (255, 255, 255))
                self.assertEqual(result.getpixel((58, 0)), (0, 0, 0))
                self.assertEqual(result.getpixel((901, 767)), (0, 0, 0))

    def test_missing_input_fails(self):
        self.assertFalse(convert_to_red_black_white("no-such-file.jpg", "unused.png"))


if __name__ == "__main__":
    unittest.main()
