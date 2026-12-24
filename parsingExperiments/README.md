# parsingExperiments

A small Python parser. It turns the text form of a byte string with JSON-like content (`b'{...}'`) into a dictionary of strings. Such text appears when a program writes Python `bytes` to a log or text file as-is.

## Run

You need Python 3. The script uses only the standard library.

```bash
cd parsingExperiments
python3 parsingExperiments.py              # reads inputFile.txt next to the script
python3 parsingExperiments.py other.txt
```

One run does two things:

1. It parses each non-empty line of the input file and prints the dictionary.
2. It runs three `unittest` tests.

## Use

`process_string_to_dict(line)` expects one line in this form:

```text
b'{\n\t"key1":\t"value1",\n\t"key2":\t2\n}'
```

It returns `{'key1': 'value1', 'key2': '2'}`. An empty line gives `{}`.

## Known limits

- All values are strings. Numbers, `true`, `null` and nested objects keep a JSON spelling.
- The content must be valid JSON. A bad line stops the run with its line number.
