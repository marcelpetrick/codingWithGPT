import sys
import os

def add_double_spaces(file_path):
    with open(file_path, 'r', encoding='utf-8', newline='') as file:
        lines = file.readlines()

    updated_lines = []
    ending = '\n'
    for line in lines:
        stripped_line = line.rstrip()
        if not stripped_line.endswith('  '):
            stripped_line += '  '
        ending = line[len(line.rstrip('\r\n')):] or ending  # last line: use the previous ending
        updated_lines.append(stripped_line + ending)

    with open(file_path, 'w', encoding='utf-8', newline='') as file:
        file.writelines(updated_lines)

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print("Usage: python fixMarkdownLineEnding.py <path_to_markdown_file>")
        sys.exit(1)

    file_path = sys.argv[1]
    if not os.path.isfile(file_path):
        print(f"Error: File '{file_path}' does not exist.")
        sys.exit(1)

    try:
        add_double_spaces(file_path)
    except (OSError, UnicodeDecodeError) as e:
        print(f"Error: Cannot process '{file_path}': {e}")
        sys.exit(1)
    print(f"Double spaces added to the end of each line in '{file_path}' if needed.")
