# runTestContinuously

This Bash script runs one Qt Test executable again and again, until a run reports a failure. It helps you to find flaky tests.

## Usage

You need Bash, `grep`, `awk` and a built Qt Test executable. The script takes exactly one argument: the executable.

```sh
./runTestContinuously.sh ./tst_name
```

A full path to the executable also works. Each run prints its number and the `Totals:` line:

```text
Run #1: Totals: 5 passed, 0 failed, 0 skipped, 0 blacklisted, 12ms
```

The loop stops, prints the full test output and exits with code 1 when one of these happens:

- The `failed`, `skipped` or `blacklisted` count is more than 0.
- The test exits with a non-zero status.
- The output has no `Totals:` line, for example after a crash.

Press Ctrl+C to stop it yourself.

## Known limits

- A test with a permanent `QSKIP` stops the loop at the first run.
- A test that hangs also hangs the loop. There is no timeout.
