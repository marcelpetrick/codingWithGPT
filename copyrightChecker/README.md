# copyrightChecker

Finds C++ sources and headers that lack a company copyright line, and **adds a header to them**. It is not a read-only check: it changes the files in place.

## Usage

Requirements: Python 3.6 or newer. No third-party packages.

1. Commit or back up the target tree.
2. Check the constants in `copyrightChecker.py` (table below).
3. Run the script with the directory to scan.

```sh
python3 copyrightChecker.py <directory>
```

| What to edit | Where |
|---|---|
| Paths to skip (substring match) | the `filter_list(...)` call in `leProgramme()` |
| Line to search for | `copyright_pattern` in `check_copyright()` |
| Year and company in the new header | defaults of `prepend_copyright_to_file()` |
| File types (`*.h`, `*.cpp`) | `patterns` in `check_copyright()` |

The script does these steps:

1. It searches the first 100 lines of each file for the copyright line, with any year.
2. It prints the number of files without the line, then the list after filtering.
3. It prepends a `/** ... */` block with `@file`, `@brief` and the license text to each listed file.

Line endings and a byte order mark stay as they are. The script reads files as UTF-8. It reports other files and does not change them.

Run the tests in this directory with `python3 test_copyrightChecker.py`.

## Known limits

- The skip list is hard-coded for one project.
- There is no dry run and no confirmation.
- The header year for new headers is 2023.
- The new header contains the placeholder `@brief   TODO add text here`.
