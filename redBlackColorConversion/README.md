# redBlackColorConversion

This script converts pictures to a 960×768 PNG with only red, black and white pixels. Such a picture suits a display with these three colours.

## Usage

You need Python 3 and Pillow. The script has no command-line arguments. It uses relative file names, so run it in this directory.

```sh
cd redBlackColorConversion
pip install -r requirements.txt
python3 redBlackColorConversion.py
```

| Input | Output |
| --- | --- |
| `werni.jpg` | `werni_out.png` |
| `farbkreis.jpg` | `farbkreis_out.png` |

To convert other pictures, edit the file names at the end of `redBlackColorConversion.py`.

The script does these steps:

1. It resizes the picture and keeps the aspect ratio.
2. It centres the picture on a white 960×768 canvas.
3. It maps each pixel to red, black or white, without dithering.
4. It saves the result as PNG.

If a conversion fails, the script exits with code 1. Run the test with `python3 -m unittest` in this directory.

## Sample inputs

<img src="werni.jpg" alt="Input photo: a ginger cat lies in a cardboard box on a wooden floor" width="400"> <img src="farbkreis.jpg" alt="Input picture: a colour wheel with twelve segments around a triangle and hexagon" width="250">

## Known limits

- The script overwrites existing output files without a question.
