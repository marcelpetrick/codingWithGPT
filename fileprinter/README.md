# fileprinter

This script prints the path and content of each Qt/C++ source file in a directory tree. Use it to get the sources of a project as one text stream.

## Usage

You need Python 3. The script uses only the standard library.

```sh
python3 fileprinter.py path/to/project
```

To save the output in a file:

```sh
python3 fileprinter.py path/to/project > sources.txt
```

The script searches all subdirectories. It prints only files that end in `.cpp`, `.h`, `.qrc`, `.qml` or `.pro`. To change this, edit `self.file_types` in [fileprinter.py](fileprinter.py).

Each file appears between separator lines, with its path first.

## Known limits

- A path that does not exist gives no output and no error.
- A file that cannot be decoded as text stops the run. The script catches only `IOError`.
- The script does not sort the files.
- The usage message names `script.py`, not `fileprinter.py`.
