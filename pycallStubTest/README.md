# pycallStubTest

A stub that shows how a Bash script gets a yes/no result from a Python script through the exit code. The example task is "detect cats", but there is no detection logic.

## Run

You need Bash and Python 3.

```bash
cd pycallStubTest
bash call-detect_cats.sh
```

The comment in the script records this output:

```text
Return Value: 0
Cat is detected.
```

## How it works

`call-detect_cats.sh` runs `python3 detect_cats.py foo/test 10`. The two arguments are the path to check and the number of frames. `detect_cats.py` exits with `0` for "detected", `1` for "not detected" and `2` for an error. The shell script reads the code from `$?`.

To add real detection, replace the body of `detect_cats()` in `detect_cats.py`.

## Known limits

- `detect_cats()` always returns `True`. It ignores both arguments.
