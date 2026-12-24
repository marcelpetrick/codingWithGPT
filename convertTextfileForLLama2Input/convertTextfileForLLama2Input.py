import os
import sys
import fileinput

def add_backslash_to_lines_inplace(input_file):
    """Convert input_file in place. Return True on success."""
    backup_file = input_file + '.bak'
    # A second run would replace the original in the backup with converted text.
    if os.path.exists(backup_file):
        print(f"Error: Backup already exists: {backup_file}. Move or delete it first.", file=sys.stderr)
        return False
    try:
        # Read the whole file first, so that an unreadable file stays untouched
        with open(input_file) as infile:
            infile.read()
        # Use fileinput to modify the input file in place
        with fileinput.FileInput(input_file, inplace=True, backup='.bak') as infile:
            for line in infile:
                # Remove leading/trailing whitespaces and newlines
                line = line.strip()
                # Append a backslash to the end of the line
                line += " \\"
                # Print the modified line to the input file (this will overwrite the original content)
                print(line)
    except FileNotFoundError:
        print(f"Error: File not found: {input_file}", file=sys.stderr)
        return False
    except Exception as e:
        print(f"An error occurred: {e}", file=sys.stderr)
        return False
    return True


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python convertTextfileForLLama2Input.py <input_file>")
        sys.exit(1)

    input_file_name = sys.argv[1]
    if not add_backslash_to_lines_inplace(input_file_name):
        sys.exit(1)
    print(f"Conversion successful. Input file '{input_file_name}' modified in place.")
