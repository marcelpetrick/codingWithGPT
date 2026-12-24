# logHandler

A Python script that writes the piped output of a program into timestamped log files. It starts a new file at a size limit and deletes old files, so logs do not fill the disk.

## Usage

You need Python 3 only. The script writes into the current directory. Replace the paths below with your own.

```bash
./your_program 2>&1 | python /path/to/logHandler.py --max_size=10 --max_files=2
```

| Argument | Default | Meaning |
|---|---|---|
| `--max_size` | 10 | size limit of one file, in MiB |
| `--max_files` | 2 | number of timestamped log files to keep |

File names have the form `YYYYMMDD-HHMMSS.log`. If the file exists and is not full, the script appends to it. If it is full, the new name gets a counter, for example `YYYYMMDD-HHMMSS_0001.log`.

The script deletes only files with these names. Other `*.log` files stay.

## Test input

`configurableLoremIpsum.py` prints filler text until you stop it. `--rate` is the pause in milliseconds (default 100). `--line` is the number of characters in each line (default 1024).

```bash
python configurableLoremIpsum.py --rate=10 --line=1024 | python logHandler.py --max_size=1 --max_files=3
```

Run the unit tests with `python -m unittest` in this directory.

## Known limits

- The script also deletes timestamped files from earlier runs in the same directory.
- A file can grow past the limit by one line. The script checks the size before a write.
- The input does not appear on the terminal.
