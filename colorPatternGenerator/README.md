# colorPatternGenerator

A Python script that draws two rows of 10 color steps into a 960x768 lossless PNG: black to red, and white to black. Use it as a simple test pattern for color and gray levels.

<img src="generated_image.png" width="480" alt="White image with two rows of ten squares at the top: the first row steps from black to red, the second from white to near black">

## Usage

You need Python 3 and [Pillow](https://pypi.org/project/pillow/).

```sh
pip install -r requirements.txt
python colorPatternGenerator.py
```

The script writes `generated_image.png` to the current directory and overwrites an existing file. It takes no arguments. To change the result, edit `width`, `height` or the two loops in [colorPatternGenerator.py](colorPatternGenerator.py).

## Known limits

- The committed example picture is older: its last red and gray squares are not yet full red and black.
- The first gray square is white, so you cannot see it on the white background.
- The number of squares (10) is fixed in several places in the code.
