# fixMarkdownLineEnding

This script puts two spaces at the end of each line of a Markdown file. In Markdown, two trailing spaces make a hard line break, so lines such as verses stay separate.

## Usage

You need Python 3. The script uses only the standard library.

```sh
python3 fixMarkdownLineEnding.py path/to/file.md
```

**The script changes the file in place and makes no backup.**

[testPoem.md](testPoem.md) is a sample input with mixed trailing spaces. Copy it first, because a run changes it:

```sh
cp testPoem.md /tmp/testPoem.md
python3 fixMarkdownLineEnding.py /tmp/testPoem.md
```

## Behavior and limits

- The script removes all trailing whitespace from each line, then adds exactly two spaces. A second run gives the same result.
- It does this on every line, including blank lines, headings and code blocks.
- It reads and writes UTF-8 and keeps the line endings (LF or CRLF). A file that is not UTF-8 stays unchanged, and the exit code is 1.
