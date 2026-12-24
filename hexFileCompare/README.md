# hexFileCompare

A small Qt test program that compares two files in two ways: as text and as binary. The two results can differ, for example with a trailing newline or with Windows line ends (CRLF).

## Usage

You need CMake 3.16 or later, a C++17 compiler and Qt Core (Qt 6 or Qt 5).

1. Build the program in this directory:

   ```sh
   cmake -B build
   cmake --build build
   ```

2. Run `./build/hexfile_compare <file1> <file2> [chopLastBytes]`. The default for `chopLastBytes` is 1.

| Comparison | Line ends | Removed before the comparison |
|---|---|---|
| Text | CRLF is read as LF | one trailing newline, then the last `chopLastBytes` characters |
| Binary | compared as they are | the last `chopLastBytes` bytes, if the file is longer than that |

The program prints both results. The exit code is `0` if the binary comparison finds the files identical and `1` if it does not. It is `2` for wrong arguments or a file that cannot be opened.

## Known limits

- The default `chopLastBytes = 1` ignores the last character or byte. A difference there does not show.
- The results are printed with `qDebug`. Some Qt builds send this output to the system log when stderr is not a terminal. Set `QT_FORCE_STDERR_LOGGING=1` in that case.
