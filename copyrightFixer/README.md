# copyrightFixer

Moves the year in existing copyright lines from 2023 to 2024, for a whole source tree. This saves the manual edit of each file.

## Usage

Requirements: Python 3.6 or newer. No third-party packages.

```sh
python3 copyrightFixer.py <directory>
```

The script walks `<directory>` and its subdirectories. It reads files that end in `.h`, `.hpp`, `.cpp`, `.qml`, `.lua` or `.js`. In each line that contains `Copyright (C) 2023 Data Modul AG`, it replaces `2023` with `2024`.

To use other years, another company or other file types, edit `replace_copyright_in_file()` and `process_directory()`.

## Known limits

- It changes files in place. There is no dry run, and it does not report the changed files. Use `git diff` to review them.
- It replaces every `2023` in a matching line, not only the copyright year.
- A file that is not valid UTF-8 stops the run with an error. Files processed before it stay changed.
- On Linux, a changed file with CRLF line endings gets LF line endings.
- It does not skip directories such as `node_modules` or build output.
- A wrong directory path gives no error message.
