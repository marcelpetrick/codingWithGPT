# parsingExperiments

A small Python parser. It turns the text form of a byte string with JSON-like content (`b'{...}'`) into a dictionary of strings. Such text appears when a program writes Python `bytes` to a log or text file as-is.

## Run

You need Python 3. The script uses only the standard library.

```bash
cd parsingExperiments
python3 parsingExperiments.py
```

One run does two things:

1. It parses each line of `inputFile.txt` and prints the dictionary.
2. It runs two `unittest` tests.

## Use

`process_string_to_dict(line)` expects one line in this form:

```text
b'{\n\t"key1":\t"value1",\n\t"key2":\t2\n}'
```

It returns `{'key1': 'value1', 'key2': '2'}`. To read another file, change `file_path` in `test_run()`.

## Known limits

- This is not a JSON parser. A comma inside a value breaks the parsing.
- An item without `:`, for example from an empty line, raises `ValueError`.
- All values are strings. The parser removes every double quote, also inside a value.
- `test_run()` runs on import too. Disable the call before you import the functions.
- The paths are relative, so run the script from its own directory.
- A test writes `test_input_file.txt` into the current directory and does not delete it.
