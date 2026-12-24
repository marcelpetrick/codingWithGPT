# Simple image viewer

A PyQt5 window that steps through the PNG files of one directory with the arrow keys, with a slide animation.

## Usage

Requirements: Python 3 and PyQt5 (`requirements.txt` pins 5.15.11).

```sh
pip install -r requirements.txt
cd /path/to/your/pictures
python /path/to/simpleImageViewer/simpleImageViewer.py
```

The viewer takes no arguments. It reads the `.png` files of the current directory, sorted by name, and opens maximized.

| Key | Action |
| --- | --- |
| Right arrow | Next picture |
| Left arrow | Previous picture |

The list wraps around at both ends. The next picture loads after an animation of 500 ms. To change this time, edit `setDuration(500)`.

## Known limits

- The viewer does not scale pictures to the window. It shows them at a scale of 1:1.
- The slide moves the horizontal scroll bar. A picture that fits into the window width has no room to slide.
- In a directory without `.png` files, the viewer prints an error and exits with code 1.
- Other formats and upper-case `.PNG` names are ignored.
