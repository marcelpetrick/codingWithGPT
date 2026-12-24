# Date Converter GUI

A desktop window that converts a pasted list of US dates (MM/DD/YYYY) to German dates (DD.MM.YYYY). It checks each line separately, so you can paste mixed input.

<img src="dateConverter.png" width="400" alt="Date converter window with US dates in the upper field and the German dates in the lower field">

## Usage

Requires Python 3.10 or later with Tkinter. No other packages are necessary.

```bash
python main.py
```

Paste the dates into the upper field. Copy the result from the lower field. A line that is not a valid US date stays as it is.

Ctrl+A selects all text and Ctrl+C copies it, in both fields. Ctrl+X and Delete work in the upper field.

To run the built-in unit tests:

```bash
python main.py --tests
```

## Known limits

- Text after a date on the same line is dropped from the output.
- The output updates on a key release. A paste with the mouse does not update it until you press a key.
