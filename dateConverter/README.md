# Date Converter GUI

A desktop window that converts a pasted list of US dates (MM/DD/YYYY) to German dates (DD.MM.YYYY). It checks each line separately, so you can paste mixed input.

<img src="dateConverter.png" width="400" alt="Date converter window with US dates in the upper field and the German dates in the lower field">

## Usage

Requires Python 3.10 or later with Tkinter. No other packages are necessary.

```bash
python main.py
```

Paste the dates into the upper field. Copy the result from the lower field. If a line starts with a valid US date, the date is converted and the rest of the line stays. All other lines stay as they are.

Ctrl+A selects all text and Ctrl+C copies it, in both fields. Ctrl+X and Delete work in the upper field.

To run the built-in unit tests:

```bash
python main.py --tests
```

## Known limits

- Only a date at the start of a line is converted.
