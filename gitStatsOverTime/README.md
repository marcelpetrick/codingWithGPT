# Git statistics over time

`gitStatsOverTime.py` counts the commits of a Git repository per day or per month.
It shows when a project was active, as text in the terminal.

## Usage

You need Python 3 and `git`. There are no other dependencies.

```bash
python3 gitStatsOverTime.py /path/to/repo [--month] [--bars]
```

| Option | Effect |
| --- | --- |
| none | One line per day with the commit count per author, for example `2024-12-13: AH 3, BC 1`. |
| `--month` | Group by month. |
| `--bars` | Show the total count and one `▒` for each commit, without authors. |

Authors are shown as initials: the first letter of the first and of the last name. The script applies `.mailmap`.

## Example output

```bash
$ python3 gitStatsOverTime.py ../ --bars --month
2023-04: 35: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2023-05: 49: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2023-06: 22: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2023-07:  4: ▒▒▒▒
2023-08: 69: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2023-09: 31: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2023-10:  2: ▒▒
2023-11: 10: ▒▒▒▒▒▒▒▒▒▒
2023-12: 38: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2024-01: 10: ▒▒▒▒▒▒▒▒▒▒
2024-02: 10: ▒▒▒▒▒▒▒▒▒▒
2024-03: 25: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2024-04: 17: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2024-05:  3: ▒▒▒
2024-06: 11: ▒▒▒▒▒▒▒▒▒▒▒
2024-07:  8: ▒▒▒▒▒▒▒▒
2024-08: 12: ▒▒▒▒▒▒▒▒▒▒▒▒
2024-10:  5: ▒▒▒▒▒
2024-11: 14: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2024-12:  3: ▒▒▒
2025-01:  5: ▒▒▒▒▒
2025-02:  1: ▒
2025-03: 18: ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
2025-04:  7: ▒▒▒▒▒▒▒
2025-05:  9: ▒▒▒▒▒▒▒▒▒
2025-06:  9: ▒▒▒▒▒▒▒▒▒
2025-07:  1: ▒
```

## Chart in a spreadsheet

Monthly counts of another example project, drawn as a bar chart in a spreadsheet editor:

![Spreadsheet bar chart of commits per month from 2019-08 to 2024-12, with a peak of about 210 in late 2020](OverviewCommitsPerMonthExampleProject.png)

## Known limits

- Days and months without commits are not shown.
- Bars are not scaled. A period with many commits gives a very long line.
- Authors with the same initials are added together.
- The script has no CSV export. For a chart, convert the text output yourself.
