# kug_checker

A command-line script that checks an Excel time sheet for KUG and prints each problem it finds. It replaces a manual review of the sheet.

## Usage

You need Python 3 with `pandas` and `openpyxl`. Run these commands in this directory.

```bash
pip install -r requirements.txt
python kug_checker.py input.xlsx
```

The script prints one `Error:` line for each failed check, or `All checks passed. The sheet is correct.` It does not change the workbook.

## Checks

| Check | Reports an error when |
|---|---|
| Employee name | the row `Name des Mitarbeiters:` is missing, or its fourth column is empty |
| Vacation days | any cell in the column `Unnamed: 7` is empty |
| Bottom date | the second column of the last row is empty |
| Daily hours | any number in the column `Unnamed: 4` is above 10 |
| Sum of hours | the value at data index 42 in `Unnamed: 4` is not 136 |

The sheet name `KUG_April`, the 12 skipped rows and the limits are constants in `kug_checker.py`. Edit them for a different sheet layout.

## Known limits

- The script cannot report success for a sheet with the correct sum. The sum 136 is in the column that the daily-hours check reads, and 136 is above 10.
- The error texts name column G and cell E53. The code reads `Unnamed: 7` and data index 42, which normally are column H and row 56.
- The repository has no sample workbook.
