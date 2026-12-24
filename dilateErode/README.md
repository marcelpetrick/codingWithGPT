# dilateErode

A short OpenCV experiment with erosion and dilation on a picture of black text on a white background. The author's verdict in the code: "result is not what I planned to have".

## Usage

The script needs Python 3 with OpenCV (`cv2`) and NumPy:

```sh
pip install opencv-python numpy
cd dilateErode
python3 dilateErode.py
```

It does these steps:

1. It reads `20230511.png` as a greyscale picture.
2. It erodes the picture with a 3x3 kernel, one iteration, and writes `erosion.png`. On this input, the black text gets thicker.
3. It dilates the eroded picture with the same kernel and writes `dilation.png`. The text gets thin again, but some details of the letters stay filled.

To try other settings, edit the input file name, the kernel size or `iterations` in [`dilateErode.py`](dilateErode.py).

## Known limits

- The file names are hard-coded, and the script must run from this directory.
- Each run overwrites `erosion.png` and `dilation.png`.
- The code comment gives a kernel size of 5, but the kernel is 3x3.
- There is no requirements file.
