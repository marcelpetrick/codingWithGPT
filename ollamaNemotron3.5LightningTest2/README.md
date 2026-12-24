# Markdown → Unicode Converter

A small Qt 6 desktop application that replaces Markdown syntax with Unicode characters while you type. Use it for text in places that do not render Markdown.

It is a code-generation trial for a local Ollama model. The task is in [taskDescription.md](taskDescription.md), and all code is in [src/main.cpp](src/main.cpp).

## Build and run

You need Qt 6 (Core, Gui, Widgets), CMake 3.16 or later and a C++17 compiler.

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/markdown_unicode
```

Type or paste Markdown on the left. The result is on the right. The line at the bottom shows the last status message with the time and the character counts.

## Conversions

| Markdown | Output |
|---|---|
| `# H1`, `## H2` | text in a box of line characters |
| `### H3` to `##### H5` | text between symbols, for example `■ H3 ■` |
| `###### H6` | text with a capital first letter |
| `**bold**`, `*italic*`, `_italic_`, `***both***` | mathematical bold and italic letters (defective, see below) |
| `- item`, `* item` | `• item` |
| `1. item` | `₁• item` |
| `> quote` | `│ quote` |
| `` `code` `` | `▸code◂` |
| `~~text~~` | text between the symbols U+23CD and U+23CE |
| `---`, `***`, `___` | a line of at least 40 `━` characters |
| ` ``` ` or `~~~` | a small box with the language name or `code` |

To change a conversion, edit the class `MarkdownToUnicodeConverter`.

## Known limits

These come from reading the code:

- Bold and italic output is wrong. The code stores the letters in one `QChar`, but these code points are above U+FFFF and do not fit.
- `__bold__` stays unchanged, although the input hint lists it.
- Inline code removes the character after the closing backtick.
- Underscores inside words, as in `snake_case_name`, count as italic markers.
- The text inside a code fence is converted too. The closing fence makes a second box.
- Indented list items are not converted.
- The right border of the H1 and H2 boxes does not align with the text line.
- There are no tests, and you cannot open or save files.

## License

The first version of this README names the MIT License. This directory has no license file. The [LICENSE](../LICENSE) of the repository is GPL-3.0.
