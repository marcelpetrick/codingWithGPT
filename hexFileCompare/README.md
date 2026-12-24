# hexFileCompare

A small Qt test program that compares two files in two ways: as text and as binary. The two results can differ, for example with a trailing newline or with Windows line ends (CRLF).

## Usage

You need CMake 3.16 or later, a C++17 compiler and Qt Core (Qt 6 or Qt 5).

1. Set `file1`, `file2` and `chopLastBytes` in `main()` in `main.cpp`. The program has no command line arguments.
2. Build the program in this directory:

   ```sh
   cmake -B build
   cmake --build build
   ```

3. Copy the two files into this directory, or set full paths in step 1.
4. Run `./build/hexfile_compare`.

| Comparison | Line ends | Removed before the comparison |
|---|---|---|
| Text | CRLF is read as LF | one trailing newline, then the last `chopLastBytes` characters |
| Binary | compared as they are | the last `chopLastBytes` bytes, if the file is longer than that |

The program prints both results. The exit code is `0` if the binary comparison finds the files identical, else `1`.

## Known limits

- The two `.hex` files named in `main.cpp` are not part of this repository. Use your own files.
- The default `chopLastBytes = 1` ignores the last character or byte. A difference there does not show.
