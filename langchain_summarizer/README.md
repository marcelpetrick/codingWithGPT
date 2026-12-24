# langchain_summarizer

An unfinished start of a summarizer for long text files, based on LangChain. It only loads `sample.txt`: it has no summary step, no prompt and no output.

## Goal

The comment in the script states the goal. Read a text file of any length and summarize it with a variable prompt.

## Usage

You need Python 3 and a LangChain release that still has `langchain.document_loaders`. Run the script in this directory, because the file name `sample.txt` is relative.

```bash
pip install langchain
python langchain_summarizer.py
```

The script has no `print` call. To load a different file, edit the `TextLoader("sample.txt")` line.

`sample.txt` is the test input: a transcript of a podcast interview about prompt engineering.

## Known limits

- The script uses the old import path `langchain.document_loaders`. Newer LangChain releases provide the loader in `langchain_community`.
- No requirements file pins a LangChain version.
