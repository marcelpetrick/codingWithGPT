# langchain_summarizer

An unfinished start of a summarizer for long text files, based on LangChain. It only loads `sample.txt`: it has no summary step, no prompt and no output.

## Goal

The comment in the script states the goal. Read a text file of any length and summarize it with a variable prompt.

## Usage

You need Python 3 and `langchain-community`.

```bash
pip install langchain-community
python langchain_summarizer.py
```

The script prints nothing on success. To load a different file, edit the `TextLoader(...)` line.

`sample.txt` is the test input: a transcript of a podcast interview about prompt engineering.

## Known limits

- No requirements file pins a `langchain-community` version.
