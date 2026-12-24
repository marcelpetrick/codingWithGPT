import re
import sys


def process_line(line):
    # Find first occurrence of ':' character
    index = line.find(':')

    # If ':' exists, remove everything before it
    # Keep the rest of the line as it is
    if index != -1:
        return line[index + 1:].strip()
    else:
        # If there's no ':' character in the line, remove only the commit hash
        return re.sub(r'^[0-9a-f]{7,64}(\s+|$)', '', line.strip())


if __name__ == '__main__':
    # Read input from the pipe line by line
    for line in sys.stdin:
        print(process_line(line))
