# qTestSummer

This script adds up the `Totals:` lines of many Qt Test executables. You get one total for a full `make check` run.

## Usage

You need Python 3. The script uses the standard library only. It reads from standard input and has no arguments.

Run this in your Qt build directory. Replace `/path/to` with the location of the script.

```sh
make check | grep Totals | python3 /path/to/qTestSummer.py
```

You can also use a saved log:

```sh
grep Totals make_check.txt | python3 /path/to/qTestSummer.py
```

Example input:

```text
Totals: 5 passed, 0 failed, 0 skipped, 0 blacklisted, 12ms
Totals: 3 passed, 1 failed, 0 skipped, 0 blacklisted, 30ms
```

The script prints this line for that input:

```text
Totals: 8 passed, 1 failed, 0 skipped, 0 blacklisted, 42ms
```

## Known limits

- Keep the `grep`. The script adds every line that has exactly five integers, with or without `Totals`.
- The script silently ignores a line with more or fewer than five integers. A `grep` over several files adds file names to the lines, and digits in a name break the count.
- The exit code does not show test failures. Read the `failed` number.
