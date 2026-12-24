# Most Simple Time Tracker

A small PyQt5 window that records how much time you spend on each task. You type a task name, select it, and the tool adds one log line each second.

## Run

Requirements: Python 3.8 or later and PyQt5 5.15.11.

```bash
python -m pip install -r requirements.txt
python mostSimpleTimeTracker.py
```

## Use

1. Type a task name (maximum 30 characters) and press Enter. The task is selected. A name that exists already is not added again.
2. Select another task to change what is recorded.
3. Read the totals for today at the bottom of the window, longest first, in hours, minutes and seconds.
4. Close the window to stop.

## Files

The tool reads and writes these files in the current working directory.

| File | Content |
|---|---|
| `YYYY-MM-DD.txt` | One task name per recorded second, one file per day. [`2024-10-08.txt`](2024-10-08.txt) is a sample. |
| `config.ini` | Task list and current selection. Written on close, read on start. Task names keep colons and casing. |

## Known limits

- You cannot pause or remove a task in the window. To pause, add a task such as `pause`.
- The totals show task names in lower case. Names that differ only in case are added together.
- `config.ini` stores `=`, `%` and a leading `[` as `%3D`, `%25` and `%5B`.
- The tool counts timer ticks, one per second. It does not measure elapsed clock time.
- The window shows only the totals of the current day.

## License

This project is licensed under the GPL-3.0 License.

## Author

Created by Marcel Petrick. For any questions, contact mail@marcelpetrick.it.
