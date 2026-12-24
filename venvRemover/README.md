# venvRemover

A zsh script that finds all `.venv` directories below a path, shows their sizes and deletes them after one confirmation. Use it to keep virtual environments out of a backup.

`git clean` can also do this, but this script removes only the `.venv` directories.

## Run

Requirements: zsh, plus `realpath`, `du -b` and `numfmt` from GNU coreutils.

```bash
./venvRemover.sh              # search below the current directory
./venvRemover.sh /some/path   # search below this path
```

Example:

```
$ ./venvRemover.sh
Found the following .venv directories with their sizes:
15M  ./analyzeGPX/.venv
247M  ./faceRecognitionForFolder/.venv
211M  ./mostSimpleTimeTracker/.venv
32M  ./jpg2printablePDF/.venv
575M  ./icecreamPriceMapping/.venv
454M  ./AnswerGeist/.venv
5.4G  ./videoTranscriptionLocally/.venv
161M  ./treemapVisualisation/.venv
117M  ./rsthtech_RSH_A13_5_programmableUsbHub/.venv
30M  ./linkedin_API_test/.venv

Total size to be deleted: 7.0G

Do you want to delete all of them? [y/N]: n
Aborted. No directories were deleted.
```

The exit code is 0 for success or an abort, 1 if a deletion failed, and 2 if the path is not a directory.

Run the test with `./test_venvRemover.sh`. It uses only a temporary directory.

## Known limits

- It finds only directories with the exact name `.venv`.
- You cannot select single directories. The answer `y` deletes all of them.
