# Azure DevOps tools

Small Python scripts that export tagged Azure DevOps work items to text files and draw them on a timeline.
They give a ticket overview outside the Azure DevOps web pages.

## Setup

You need Python 3, a Personal Access Token (PAT) and these packages:

```sh
pip install -r requirements.txt
```

1. Save the PAT in `test_pat_full_access.txt` in the directory where you run the scripts.
2. Set the organization URL in `officialPythonApi.py` or `getAllOurTickets.py`.
3. In `getAllOurTickets.py`, also set the project in the work item URL.
4. Check the project index and the tags in the script.

## Scripts

There are two separate export chains. The output of one chain does not fit the other.

| Script | Input | Output |
|---|---|---|
| `officialPythonApi.py` | Work items with tags `Update_3` and `DMO_toImplement` | `collectedUpdate3Tickets_<timestamp>.txt` |
| `chartCreator.py` | Newest `collectedUpdate3Tickets_*.txt` | `tickets_plot_<timestamp>.png` |
| `getAllOurTickets.py` | Work items with tag `DMO_toImplement` | `tickets_DMO_toImplement_<timestamp>.txt` |
| `devopsOutputToPlainOutput.py` | A file from `getAllOurTickets.py` | `tickets_plain_output_<time>.txt` with `title; URL; resolved date` |
| `getUrlsFromOdsChart.py` | An `.ods` spreadsheet | Column C of the first sheet, on stdout |

Timeline chart:

```sh
python3 officialPythonApi.py
python3 chartCreator.py
```

Plain ticket list (use the file name that the first command wrote):

```sh
python3 getAllOurTickets.py
python3 devopsOutputToPlainOutput.py tickets_DMO_toImplement_<timestamp>.txt
```

Spreadsheet column:

```sh
python3 getUrlsFromOdsChart.py <file.ods>
```

The PAT file and the `collected*` and `tickets*` outputs are in `.gitignore`.

## Known limits

- The organization URL, the tags and the PAT file name are fixed in the code. `getAllOurTickets.py` also fixes the project in the work item URL.
- Both export scripts use the second project that the API returns (index 1).
- `chartCreator.py` draws a fixed "start of implementation" line at 2023-06-01.
- `chartCreator.py` cannot read the `dd.mm.yyyy` dates from `getAllOurTickets.py`.
- `devopsOutputToPlainOutput.py` keeps only the last `_` part of the input name. The output name has the time but not the date.
- A comment in `getUrlsFromOdsChart.py` says column G, but the script reads column C.
- The package versions in `requirements.txt` are not pinned.
