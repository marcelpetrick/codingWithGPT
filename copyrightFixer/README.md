# copyrightFixer

Moves the year in existing copyright lines from 2023 to 2024, for a whole source tree. This saves the manual edit of each file.

## Usage

Requirements: Python 3.6 or newer. No third-party packages.

```sh
python3 copyrightFixer.py <directory>
```

The script walks `<directory>` and its subdirectories. It reads files that end in `.h`, `.hpp`, `.cpp`, `.qml`, `.lua` or `.js`. In each line that contains `Copyright (C) 2023 Data Modul AG`, it replaces the year `2023` in this phrase with `2024`. Line endings stay as they are.

The script reads files as UTF-8. It reports a file that it cannot process, continues, and exits with code 1. A wrong directory path gives exit code 2.

Run the tests in this directory with `python3 test_copyrightFixer.py`.

To use other years, another company or other file types, edit `replace_copyright_in_file()` and `process_directory()`.

## Known limits

- It changes files in place. There is no dry run, and it does not report the changed files. Use `git diff` to review them.
- It does not skip directories such as `node_modules` or build output.
