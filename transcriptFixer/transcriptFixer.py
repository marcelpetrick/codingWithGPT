import re
import textwrap
import sys

TIMESTAMP_RE = re.compile(r"\s*\d+(:\d\d)+\s*")

def remove_lines_and_format(input_filename, output_filename):
    with open(input_filename, 'r', encoding='utf-8-sig') as f:
        lines = f.readlines()

    # Remove every second line. Start with the second line if the first one is a timestamp.
    first_text_line = 1 if lines and TIMESTAMP_RE.fullmatch(lines[0]) else 0
    lines = lines[first_text_line::2]

    # Join the remaining lines
    text = ' '.join(lines)

    # Format to line length of max 100 characters with word wrapping
    formatted_text = '\n'.join(textwrap.wrap(text, width=100))

    # Do not overwrite the output with nothing
    if not formatted_text:
        raise ValueError(f"no text found in '{input_filename}'")

    with open(output_filename, 'w', encoding='utf-8') as f:
        f.write(formatted_text)

def main():
    if len(sys.argv) != 3:
        print("Usage: python3 transcriptFixer.py input.txt output.txt", file=sys.stderr)
        return 2

    input_filename = sys.argv[1]
    output_filename = sys.argv[2]

    try:
        remove_lines_and_format(input_filename, output_filename)
    except (OSError, ValueError) as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    print(f"The formatted text has been written to '{output_filename}'.")
    return 0

if __name__ == "__main__":
    sys.exit(main())

# python3 transcriptFixer.py input.txt output.txt
