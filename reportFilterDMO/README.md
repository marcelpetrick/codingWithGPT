# reportFilterDMO

A small script that filters a pasted hours report. It shows which of the watched people have an accumulated delta within or outside ±8 hours.

## Usage

You need Python 3. There are no other dependencies. Pass the whole report as one argument:

```bash
python3 main.py "<pasted report>"
```

To read the report from a file (here `data.txt`, your own file):

```bash
python3 main.py "$(cat data.txt)"
```

The script does not read standard input.

## Input format

Put each cell on its own line. Five lines make one row, in this order:

1. `Department`
2. `Name`
3. `Acc. Delta 2025`
4. `thereof March 2025`
5. `thereof prior months`

## Output

The script lists the people outside ±8 hours first, then the people within. The values -8 and 8 count as within. It uses only the third column.

The script exits with code 1 if the input has no usable row for a watched name. Run the test with `python3 -m unittest` in this directory.

## Configuration

Edit `TARGET_NAMES` in [main.py](main.py) to choose the people. The names in the repository are placeholders. A row matches if its name contains one of these strings. The match is case-sensitive.

## Known limits

- The script removes empty lines before it groups the rows. An empty cell or an extra line shifts all later rows.
- If the line count is not a multiple of 5, the script prints a warning and ignores the incomplete last row.
- The script skips a row, with a warning, if the delta is not a whole number (for example `7,5`).
- The year and month in the column names are fixed in the code. The script uses them only to skip a header row, which it detects by `Department`.
