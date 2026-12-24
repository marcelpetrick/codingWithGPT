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

The loop stops when the `failed` or `blacklisted` count is more than 0. Press Ctrl+C to stop it yourself.

## Known limits

- **Skipped tests do not stop the loop.** The script reads the wrong `awk` field for the skipped count.
- **A crash does not stop the loop.** Without a `Totals:` line, the script prints only `Run #N:` and continues. Its "No 'Totals:' line found" message never appears.
- The script shows only the `Totals:` line. It discards all other test output, including the failure details.
- A path with spaces does not work, because the script does not quote the executable.
