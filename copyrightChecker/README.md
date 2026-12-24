# copyrightChecker

Finds C++ sources and headers that lack a company copyright line, and **adds a header to them**. It is not a read-only check: it changes the files in place.

## Usage

Requirements: Python 3.6 or newer. No third-party packages.

1. Commit or back up the target tree.
2. Edit the constants in `copyrightChecker.py` (table below).
3. Run the script. It takes no arguments.

```sh
python3 copyrightChecker.py
```

| What to edit | Where |
|---|---|
| Directory to scan (hard-coded) | `directory_to_check` in `leProgramme()` |
| Paths to skip (substring match) | the `filter_list(...)` call in `leProgramme()` |
| Line to search for | `copyright_text` in `check_copyright()` |
| Year and company in the new header | defaults of `prepend_copyright_to_file()` |
| File types (`*.h`, `*.cpp`) | `patterns` in `check_copyright()` |

The script does these steps:

1. It searches the first 100 lines of each file for the copyright line.
2. It prints the number of files without the line, then the list after filtering.
3. It prepends a `/** ... */` block with `@file`, `@brief` and the license text to each listed file.

## Known limits

- The scan directory and the skip list are hard-coded for one project.
- There is no dry run and no confirmation.
- The match is exact, including the year 2023. A file with another year gets a second header.
- The new header contains the placeholder `@brief   TODO add text here`.
- The rewrite uses text mode. On Linux, CRLF line endings become LF.
- The script has no `__main__` guard. An import also runs it.
