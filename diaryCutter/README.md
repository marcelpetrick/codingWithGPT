# diaryCutter

The start of a tool that cuts a Markdown diary into monthly parts. At this time it only splits the file into entries and prints them.

## Usage

The script needs Python 3 and no extra packages. Run it from this directory, because it reads `diary.md` from the current directory:

```sh
cd diaryCutter
python3 diaryCutter.py
```

The output is one Python list of `(headline, text)` pairs. The script stops with exit code 1 on a wrong headline, on text before the first headline, or on a missing file. To read a different file, change `file_path` in `main()`.

Each entry starts with a headline in the format `# yyyymmdd hhmm`:

```markdown
# 20230105 0815
The frost glitters outside, a silver world awakening.
```

Every line that starts with `# ` counts as a headline.

[`diary.md`](diary.md) is the sample input. It contains one wrong headline, `# 2a230412 1420`, so the script stops at that line.

## Known limits

- The script writes no files. The planned `<year><month>.dm` output and the grouping by month are not implemented.
- The headline check tests only the digit pattern, not whether the date and time exist.
