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

A file passes if one of its first 20 lines is exactly this text, apart from leading and trailing spaces:

```text
Copyright (C) 2023
```

To change the text, edit `check_copyright()`. To change the file types, edit `extensions` in `main()`. The defaults are `.cpp` and `.h`.

## Known limits

- The whole line must match. `// Copyright (C) 2023`, ` * Copyright (C) 2023` or a line with an owner name counts as missing.
- The year is fixed to 2023.
- The exit code is `0` even if files are missing, so a CI job does not fail.
- A wrong directory path gives no output and no error.
- A file that does not decode with the default text encoding can stop the script with an error.
