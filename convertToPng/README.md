# convertToPng

Two small Python scripts for a folder of pictures. `convertToPng.py` collects all images as PNG files in one subfolder. `toPDF.py` puts PNG files into one PDF.

## Requirements

Python 3.12+ and [Pillow](https://python-pillow.org).

```bash
pip install -r requirements.txt
```

## Usage

Both scripts work on the current directory. They take no arguments. Run them from the image directory and give the path to the script.

```bash
python /path/to/convertToPng/convertToPng.py
```

This converts `jpg`, `jpeg`, `webp` and `wbp` files to RGBA PNG and copies existing PNG files. It turns photos as their EXIF orientation tag says. The results go to the `png/` subfolder. If two files have the same base name, such as `a.jpg` and `a.png`, the results are `a.png` and `a_jpg.png`. If an image fails, the script converts the others and exits with code 1.

```bash
cd png
python /path/to/convertToPng/toPDF.py
```

This writes `result_<YYYYMMDD_HHMMSS>.pdf`. The PNG files are sorted by name, one on each page. Each page is 1080×1080 pixels, with the picture scaled to fit on a white background. Transparent areas become white. Without PNG files, the script exits with code 1.

To change the page size or colour, edit `TARGET_SIZE` and `BACKGROUND_COLOR` in `toPDF.py`.

## Tests

Six tests cover `convertToPng.py` only. Run them in this directory:

```bash
python test_convertToPng.py
```

## Known limits

- Subdirectories are not searched.
