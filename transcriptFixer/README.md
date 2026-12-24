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

- The script keeps every second line. It starts with line 2 if line 1 is a timestamp, else with line 1.
- The output is one paragraph. It has double spaces where lines were joined.
- Input and output are UTF-8.
