# tempfileExample

A short Python example of the `tempfile` module. It creates a private temporary directory with one file in it, and then waits so that you can inspect both.

## Run

Python 3, standard library only. The script has no arguments.

```sh
python3 tempfileExample.py
```

1. Read the two printed paths.
2. Inspect the directory and the file from a second terminal.
3. Press Ctrl+C to stop the script.

The script sets mode `0700` on the directory and `0600` on the file. The file contains `Example content`.

## Known limits

- The wait is an empty `while True` loop. It uses one CPU core until you stop it.
- The file uses `delete=False`. Thus `NamedTemporaryFile` does not delete it, although a comment in the code says so. The file goes away only when `TemporaryDirectory` removes the directory.
- If the process is killed (for example with `kill`), the directory and the file stay on disk.
