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

The script reads files as UTF-8. It reports an unreadable file on standard error, continues, and ends with exit code 1. A path that is not a directory also gives exit code 1.

## Known limits

- The script does not sort the files.
