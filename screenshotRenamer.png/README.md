# screenshotRenamer

This command-line tool renames the PNG files of one directory to `img00.png`, `img01.png` and so on. It gives screenshots short names in the order of their modification time, oldest first.

## Usage

You need Python 3. The tool uses the standard library only.

```sh
python3 main.py [directory]
```

The default directory is the current directory. Success prints nothing. An error prints a message and returns exit code 1.

The tool changes nothing in these cases:

- The path does not exist or is not a directory.
- The directory has no PNG files.
- The directory has more than 100 PNG files.
- A target name belongs to a file or directory that is not part of the rename set.

## Tests

The tests are in `test_main.py`. `requirements.txt` pins `pytest`. Run these commands in this directory:

```sh
pip install -r requirements.txt
python3 -m pytest
```

## Known limits

- The tool renames files in place. It has no dry run and no undo.
- It does not search subdirectories.
- After a file system error, the tool restores the old names. If the restore also fails, the error message lists the affected files.
- A killed or interrupted run can leave temporary `.tmp_screenshot_renamer_*` names.
