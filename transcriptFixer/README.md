# transcriptFixer

Turns a copied video transcript, with a timestamp line before each text line, into wrapped plain text without timestamps.

## Run

Python 3, standard library only.

```sh
python3 transcriptFixer.py input.txt output.txt
```

The script overwrites the output file. The line width is 100 characters; to change it, edit `width=100` in `remove_lines_and_format`.

## Example

[input.txt](input.txt) starts with an empty line, then alternates timestamps and text:

```text

0:19
thank you for this wonderful introduction and yes what I want to talk to you about
0:24
is AI in the future of humanity now I know that this conference is focused on
```

[output.txt](output.txt) contains the joined text:

```text
  thank you for this wonderful introduction and yes what I want to talk to you about  is AI in the
future of humanity now I know that this conference is focused on  the ecological crisis facing
```

## Known limits

- The script does not detect timestamps. It keeps lines 1, 3, 5 and so on, and drops the others.
- The input must have the timestamps on the even lines, as in the example. If the first line is a timestamp, the script keeps the timestamps and drops the text.
- The output is one paragraph. It has double spaces where lines were joined.
- The script uses the default text encoding of the system.
