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
Searching for .venv directories under: /home/user/projects

Found the following .venv directories with their sizes:
15M  /home/user/projects/analyzeGPX/.venv
247M  /home/user/projects/faceRecognitionForFolder/.venv
211M  /home/user/projects/mostSimpleTimeTracker/.venv
32M  /home/user/projects/jpg2printablePDF/.venv
575M  /home/user/projects/icecreamPriceMapping/.venv
454M  /home/user/projects/AnswerGeist/.venv
5.4G  /home/user/projects/videoTranscriptionLocally/.venv
161M  /home/user/projects/treemapVisualisation/.venv
117M  /home/user/projects/rsthtech_RSH_A13_5_programmableUsbHub/.venv
30M  /home/user/projects/linkedin_API_test/.venv

Total size to be deleted: 7.0G

Do you want to delete all of them? [y/N]: n

Aborted. No directories were deleted.
```

The exit code is 0 for success or an abort, 1 if a deletion failed, and 2 if the path is not a directory.

Run the test with `./test_venvRemover.sh`. It uses only a temporary directory.

## Known limits

- It finds only directories with the exact name `.venv`.
- You cannot select single directories. The answer `y` deletes all of them.
