# cutePrinter: QR code generator and printer

A small PyQt5 window that turns typed text into a QR code and sends it to a printer. You type, see the code, and print it with one click.

<img src="cutePrinter.png" width="500" alt="cutePrinter window with a text field, the QR code of that text, a printer drop-down and a Print Now button">

## Usage

Requirements:

- Python 3
- Linux with CUPS: the script calls `lpstat` and `lp`
- PyQt5 and `qrcode[pil]` from `requirements.txt`

```bash
pip install -r requirements.txt
python3 cutePrinter.py
```

1. Type the text. The QR code updates while you type.
2. Select a printer. The default entry is "None".
3. Click "Print Now".

"Print Now" does nothing if there is no text or no printer selected. The script writes a temporary PNG file only while it prints. If `lpstat` fails, the window opens with the "None" entry only.

## Known limits

- The script reads the printer list only at startup.

## Author

Marcel Petrick - mail@marcelpetrick.it

## License

This project is licensed under the GNU General Public License v3.0.
