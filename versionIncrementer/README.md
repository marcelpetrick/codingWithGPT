# Version incrementer

This script increments the patch number of a `VERSION = X.Y.Z` line in a Qt/QMake project file. It reads the old version from another branch, so you do not have to switch branches.

## Usage

You need Python 3.10 or later and `git` on the `PATH`. There are no pip dependencies.

Run the script from inside the repository that you want to change. It finds the repository root from the current directory.

```sh
python /path/to/versionIncrementer.py
python /path/to/versionIncrementer.py --file subdir/MPT.pro
python /path/to/versionIncrementer.py --source-branch main -v
```

| Argument | Default | Meaning |
|---|---|---|
| `--file` | `MPT.pro` | File to change. A relative path starts at the repository root. |
| `--source-branch` | `development` | Branch that supplies the old version. |
| `-v`, `--verbose` | off | Show debug messages and error traces. |

Example: the source branch has `VERSION = 1.4.2`. The script writes `VERSION = 1.4.3` into the file in your working tree. It keeps a trailing `#` comment on that line.

The script keeps LF and CRLF line endings.

Test: `python -m unittest` in this directory.

The exit code is 0 on success. A runtime error gives exit code 2.

## Known limits

- The script increments only the patch number.
- The new version comes from the source branch. The script replaces the version in your working tree, even if that version is higher.
- The script reads the local branch and does not fetch.
- The file must be tracked by git, be inside the repository and exist on the source branch.
- The file needs exactly one `VERSION = X.Y.Z` line, on the source branch and in the working tree.
- The script changes the file in place. It does not commit.
