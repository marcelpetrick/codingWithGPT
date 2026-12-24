# kug_checker

A command-line script that checks an Excel time sheet for KUG and prints each problem it finds. It replaces a manual review of the sheet.

## Usage

You need Python 3 with `pandas` and `openpyxl`. Run these commands in this directory.

```bash
pip install -r requirements.txt
python kug_checker.py input.xlsx
```

The script prints one `Error:` line for each failed check, or `All checks passed. The sheet is correct.` It does not change the workbook.

The exit code is `0` if all checks pass and `1` if a check fails. It is `2` for a usage or file error.

Run the unit tests with `python -m unittest`.

## Checks

| Check | Reports an error when |
|---|---|
| Employee name | the row `Name des Mitarbeiters:` is missing, or its fourth column is empty |
| Vacation days | any cell in the column `Unnamed: 7` is empty |
| Bottom date | the second column of the last row is empty |
| Daily hours | any number in the column `Unnamed: 4` is above 10, except in the sum row |
| Sum of hours | the value at data index 42 in `Unnamed: 4` is not 136 |

The sheet name `KUG_April`, the 12 skipped rows and the limits are constants in `kug_checker.py`. Edit them for a different sheet layout.

## Known limits

- The error texts name columns and cells as the code reads them (`H`, `E56`). Earlier texts named `G` and `E53`. No sample workbook exists to confirm the layout.
- The vacation check needs a value in every data row of column H.
