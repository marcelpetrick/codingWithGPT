import os
import re
import sys

USAGE = "Usage: python3 checkForMissingCopyright.py <directory>"
COPYRIGHT_PATTERN = re.compile(r"Copyright \(C\) \d{4}")

def check_copyright(file_path):
    with open(file_path, 'r', encoding='utf-8', errors='replace') as file:
        # read the first 20 lines
        for _ in range(20):
            if COPYRIGHT_PATTERN.search(file.readline()):
                return True
    return False

def find_files(directory, extension):
    """Print each file without a copyright line and return how many there are."""
    missing = 0
    for dirpath, dirs, files in os.walk(directory):
        for filename in files:
            if filename.endswith(extension):
                file_path = os.path.abspath(os.path.join(dirpath, filename))
                try:
                    found = check_copyright(file_path)
                except OSError as error:
                    print(f"cannot read: {file_path}: {error}", file=sys.stderr)
                    found = False
                if not found:
                    print("missing: " + file_path)
                    missing += 1
    return missing

def main():
    # check if path was provided
    if len(sys.argv) == 2 and sys.argv[1] in ("-h", "--help"):
        print(USAGE)
        sys.exit(0)
    if len(sys.argv) != 2:
        print(USAGE, file=sys.stderr)
        sys.exit(2)

    directory = sys.argv[1]  # get directory path from arguments
    if not os.path.isdir(directory):
        print(f"Not a directory: {directory}", file=sys.stderr)
        sys.exit(2)

    extensions = ['.cpp', '.h']
    missing = 0
    for extension in extensions:
        missing += find_files(directory, extension)
    sys.exit(1 if missing else 0)

if __name__ == "__main__":
    main()
