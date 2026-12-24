# ollamaNemotron3.5LightningTest

A coding trial for a local model, named in the folder name. The task is a Qt6 desktop application that converts Markdown to Unicode text while you type.

| Path | Content |
|---|---|
| [`taskDescription.md`](taskDescription.md) | The task: requirements and evaluation criteria |
| [`qt6_markdown_unicode/`](qt6_markdown_unicode/README.md) | The result: all code is in `src/main.cpp` |

The folder records no score or verdict. A second trial is in [ollamaNemotron3.5LightningTest2](../ollamaNemotron3.5LightningTest2/README.md).

## Build and run

Requirements: Qt6 (Core, Gui, Widgets), CMake 3.16 or later and a C++17 compiler.

```bash
cd qt6_markdown_unicode
cmake -S . -B build
cmake --build build
./build/markdown_unicode
```

Type Markdown in the left pane. The right pane shows the converted text. The bar at the bottom shows the last status message.

## Known limits

These points come from reading `src/main.cpp`.

- Bold and italic cannot work as written. The code puts a code point above `U+FFFF` into one `QChar`, which holds only 16 bits.
- `__bold__` is not converted.
- `_italic_` has no word boundary check. It also changes names such as `a_long_name`.
- A closing code fence becomes a second "code" box. Text inside a fence is converted like normal text.
- Several empty lines become one.
- The folder also holds a built program and a `Makefile` from `qmake6` with a local absolute path. Use the CMake build above.
