# gitLogCleaner

Two small scripts that shorten `git log --oneline` output to commit subjects, for example for release notes.

| Script | Input | Output |
| --- | --- | --- |
| [gitLogCleaner.py](gitLogCleaner.py) | Lines from standard input | Text after the first `:` of each line |
| [gitLogPreparator.py](gitLogPreparator.py) | A git commit range | The same, plus the ticket number from the commit message |

## Usage

You need Python 3 and, for the commit range, `git`. The scripts use only the standard library.

Filter a log:

```sh
git log --oneline v1.12.0..v1.12.1 | python3 path/to/gitLogCleaner.py
```

Add ticket numbers. Start the script from inside the repository that you want to examine:

```sh
python3 path/to/gitLogPreparator.py v1.12.0..v1.12.1
```

A ticket number is a `#` and digits, for example `#12345`, in the subject or body. Example output, copied from the comment in the script:

```text
v1.12.1: adapted for the release (12345)
warning-fix: two different types in the conditional expressions.
API update v3.14.15 (23456)
```

## Known limits

- Both scripts cut at the first `:`. A prefix such as `fix:` is lost.
- A line without `:` stays complete, so it keeps the commit hash.
- Only the first ticket number of a commit is used.
- An empty commit range stops `gitLogPreparator.py` with an `IndexError`.
- `gitLogPreparator.py` starts one `git` process for each commit, which is slow for large ranges.
