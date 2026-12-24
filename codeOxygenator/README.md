# codeOxygenator

`codeOxygenator` sends source files to the OpenAI API and writes them back with Doxygen comments. It saves the manual work of documenting classes, methods and public interfaces.

**Warning:** The script overwrites files in place, without a backup. Commit or copy your files first.

## Usage

Requirements:

- Python 3
- `requests` (`pip install -r requirements.txt`)
- An OpenAI API key in the environment variable `OPENAI_API_KEY`

```bash
python3 /path/to/codeOxygenator/codeOxygenator.py --path=<source-directory> --type=cpp,h
```

| Argument | Meaning |
|---|---|
| `--path` | Directory to search, including subdirectories |
| `--type` | File extensions, separated by commas, for example `cpp,h` or `py` |

`codeOxygenator.py` finds the files. The `AutoDecorator` class in `autoDecorator.py` sends each file to the API. The model (`gpt-4-0125-preview`) and the prompt are constants in `autoDecorator.py`.

If a request fails or the reply is incomplete, the file stays unchanged and the script ends with exit code `1`.

Test without network access: run `python3 -m unittest` in this directory.

## Known limits

- The content of your files goes to `api.openai.com`.
- A complete reply replaces the file without any check of its text.
- A reply is limited to 4096 tokens, so a long file cannot be decorated.

## License

**codeOxygenator** is released under the GPL v3 license. Feel free to use, modify, and distribute, as long as you
keep the spirit of open source alive.

## Contact

For bugs, feature requests, or just to say hi, reach out to Marcel Petrick
at [mail@marcelpetrick.it](mailto:mail@marcelpetrick.it).
