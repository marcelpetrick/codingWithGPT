# logHandler

A Python script that writes the piped output of a program into timestamped log files. It starts a new file at a size limit and deletes old files, so logs do not fill the disk.

## Usage

You need Python 3 only. The script writes into the current directory, so start it in an empty log directory. Replace the paths below with your own.

```bash
./your_program 2>&1 | python /path/to/logHandler.py --max_size=10 --max_files=2
```

| Argument | Default | Meaning |
|---|---|---|
| `--max_size` | 10 | size limit of one file, in MiB |
| `--max_files` | 2 | number of `*.log` files to keep |

File names have the form `YYYYMMDD-HHMMSS.log`. If the file exists, the script appends to it.

## Test input

`configurableLoremIpsum.py` prints filler text until you stop it. `--rate` is the pause in milliseconds (default 100). `--line` is the number of characters in each line (default 1024).

```bash
python configurableLoremIpsum.py --rate=10 --line=1024 | python logHandler.py --max_size=1 --max_files=3
```

This command runs in the project directory, so read the first limit below.

## Known limits

- **The script deletes any `*.log` file in the current directory**, also files that it did not create. It removes files in name order until `--max_files` remain. Timestamp names sort before `fake_data.log`, so the committed file stays and uses one of the `--max_files` places.
- A file can grow past the limit. The script checks the size before a write and counts new text in characters, not bytes.
- The input does not appear on the terminal.
- Ctrl+C ends the script with a traceback.
- There are no unit tests.
