# diaryCutter

The start of a tool that cuts a Markdown diary into monthly parts. At this time it only splits the file into entries and prints them.

## Usage

The script needs Python 3 and no extra packages. Run it from this directory, because it reads `diary.md` from the current directory:

```sh
cd diaryCutter
python3 diaryCutter.py
```

The output is one Python list of `(headline, text)` pairs. To read a different file, change `file_path` in `main()`.

Each entry starts with a headline in the format `# yyyymmdd hhmm`:

```markdown
# 20230105 0815
The frost glitters outside, a silver world awakening.
```

[`diary.md`](diary.md) is the sample input.

## Known limits

- The script writes no files. The planned `<year><month>.dm` output and the grouping by month are not implemented.
- The headline check cannot fail. The split finds only correct headlines, so a wrong headline stays in the text of the entry before it. The sample has such a line: `# 2a230412 1420`.
- The script drops all text before the first correct headline.
