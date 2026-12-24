# A4 Image Slicer to Printable PDF

This script cuts a tall image into A4 pages with an overlap and writes them to one PDF.
Print the pages, then glue or tape them together to get the full picture.

## Usage

You need Python 3 with `Pillow` and `fpdf`.

```bash
pip install -r requirements.txt
python main.py QtWs_Day1.png
```

The script writes these files:

- `<image name>_sliced.pdf`, next to the input image.
- `slices/slice_001.jpg` and so on, one JPEG per page, in the current directory.

The script scales the image to the A4 width (300 DPI). To change the result, edit these constants in `main.py`:

| Constant | Default | Meaning |
| --- | --- | --- |
| `DEFAULT_OVERLAP_PERCENT` | `5` | Overlap between two pages, in percent of the page height |
| `DPI` | `300` | Resolution of each page |

The last page ends at the bottom of the image. Thus it can overlap more than the other pages.

## Example

This input is a two-day conference agenda, day 1. The result is [QtWs_Day1_sliced.pdf](QtWs_Day1_sliced.pdf).
A second pair is [QtWs_Day2.png](QtWs_Day2.png) and [QtWs_Day2_sliced.pdf](QtWs_Day2_sliced.pdf).

<img src="QtWs_Day1.png" width="300" alt="Tall dark screenshot of a conference agenda for day 1, with talks in time slots and columns per room">

## Known limits

- The script has no command-line options for overlap, DPI or the output path.
- `main()` always saves the JPEG slices.
- The script overwrites existing output without a question. The example command replaces the committed `QtWs_Day1_sliced.pdf`.
- The pages have no margin. A printer that cannot print to the edge needs "fit to page".
- `requirements.txt` lists `pytest`, but the directory has no tests.

## License

GPLv3
