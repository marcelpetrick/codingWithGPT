import os
import sys

class FileExplorer:
    def __init__(self, path):
        self.path = path
        self.file_types = ['.cpp', '.h', '.qrc', '.qml', '.pro']

    def is_target_file(self, filename):
        return any(filename.endswith(ext) for ext in self.file_types)

    def print_file_content(self, file_path):
        try:
            with open(file_path, 'r', encoding='utf-8-sig') as file:
                content = file.read()
        except (OSError, UnicodeDecodeError) as e:
            print("Error reading file {}: {}".format(file_path, e), file=sys.stderr)
            return False
        print("----------\n{}\n----".format(file_path))
        print(content)
        print("----------\n")
        return True

    def explore(self):
        success = True
        for root, dirs, files in os.walk(self.path):
            for file in files:
                if self.is_target_file(file):
                    full_path = os.path.join(root, file)
                    success = self.print_file_content(full_path) and success
        return success

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python fileprinter.py <path_to_explore>", file=sys.stderr)
        sys.exit(1)

    path = sys.argv[1]
    if not os.path.isdir(path):
        print("Error: '{}' is not a directory.".format(path), file=sys.stderr)
        sys.exit(1)
    explorer = FileExplorer(path)
    if not explorer.explore():
        sys.exit(1)
