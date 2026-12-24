# convertTextfileForLLama2Input

A Python script that appends a backslash to each line of a text file. The backslash marks line continuation, so you can give a multi-line text to a LLama 2 prompt that supports this mark.

## Usage

You need Python 3. There are no other dependencies.

**The script changes the input file in place.** It saves the previous content as `<input_file>.bak`.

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

## Known limits

- A second run replaces the `.bak` file with the already converted text. The original is then lost.
- Indentation is lost.
- Empty lines and the last line also get a backslash.
- After a "file not found" error, the script still prints "Conversion successful" and exits with code 0.
- The usage message calls the script `convert_with_backslash.py`.
