# convertTextfileForLLama2Input

A Python script that appends a backslash to each line of a text file. The backslash marks line continuation, so you can give a multi-line text to a LLama 2 prompt that supports this mark.

## Usage

You need Python 3. There are no other dependencies.

**The script changes the input file in place.** It saves the previous content as `<input_file>.bak`. If that file exists, the script stops and changes nothing. On an error, the exit code is 1.

```sh
python convertTextfileForLLama2Input.py input.md
```

[input.md](input.md) is a sample: slide notes about Scrum retrospectives. The command above changes it and creates `input.md.bak`.

For each line, the script removes leading and trailing whitespace and appends a space and a backslash.

Before:

```text
Slide 1:
    First point
```

After:

```text
Slide 1: \
First point \
```

## Tests

Run the tests in this directory:

```sh
python test_convertTextfileForLLama2Input.py
```

## Known limits

- Indentation is lost.
- Empty lines and the last line also get a backslash.
