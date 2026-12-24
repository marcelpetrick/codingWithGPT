# Certificate Generator

A Python script that creates one A4 PDF certificate for each name in an INI file. It replaces manual editing of a certificate for every recipient. The logo is drawn as vectors, so no image files are necessary.

<img src="result.png" width="400" alt="Example certificate for Bob Smith with a blue and green rosette logo, the title 'Certificate of Completion', a date line and a signature line">

## Usage

Requirements: Python 3.10+ and `reportlab` (see `requirements.txt`).

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py config.ini
```

The script writes `output/Certificate - <name>.pdf` for each recipient, for example `Certificate - Alice Johnson.pdf`.

## Configuration

Edit `config.ini`, or give the path of your own file.

| Section | Keys |
|---|---|
| `[certificate]` | `title`, `subtitle`, `issuer`, `date` (default: today) |
| `[design]` | `primary_color`, `accent_color`, `border_color`, `background_tint` (hex values) |
| `[recipients]` | `names`: one name on each line, indented |
| `[output]` | `directory` (default: `output`) |

For more Unicode characters, put `DejaVuSans.ttf` in the directory from which you run the script. The script also searches one system path each for Linux, macOS and Windows. If it finds no font, it uses Helvetica.

## Known limits

- The `subtitle` value is read but not printed on the certificate.
- The statement "This certifies that ..." is fixed in `main.py`.
- A relative output directory starts at the current directory, not at the script directory.
- Existing PDFs with the same name are overwritten.
- Write a percent sign in an INI value as `%%`.

## License

GPLv3. Feel free to use and modify.  
Author: mail@marcelpetrick.it
