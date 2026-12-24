# Check for Missing Copyright

A Python script that lists the C++ source and header files without a copyright line. It searches a directory and all its subdirectories.

## Usage

The script needs Python 3 and only the standard library.

```bash
python3 checkForMissingCopyright.py <directory>
```

It prints one line with the absolute path for each file that fails the check:

```text
missing: <absolute path>
```

It reads the files and does not change them.

## The check

A file passes if one of its first 20 lines contains `Copyright (C)` followed by a four-digit year, for example:

```text
// Copyright (C) 2023 Owner Name
```

To change the pattern, edit `COPYRIGHT_PATTERN`. To change the file types, edit `extensions` in `main()`. The defaults are `.cpp` and `.h`.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | All files pass |
| `1` | At least one file is missing the line or cannot be read |
| `2` | Wrong arguments, or the path is not a directory |

## Known limits

- The match is case-sensitive. `(c)` or the `©` sign counts as missing.
