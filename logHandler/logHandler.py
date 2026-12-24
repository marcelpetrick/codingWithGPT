# Write me a Python 3 program which can be used to ingest all the output from stdout and sterr in a unix-like environment (most likely Linux 5-x or 6.x).
# It should take all the input and put it into a file. The file name should be the current date in the format YYYYMMDD-HHSS. If there is already a file with that name, then append to it.
# The program should also check if the content of the file is bigger than 10 MiByte. If so, then create a new file. Also check if there are more than Y files open. The number of Y should be configurable via command line. The maximumum size (given before with 10 MiByte) as well.
# Write the program with proper classes. Also write unit-tests for it. And add proper sphinx-docs for the class and methods. Take care to write code which is fitting to the existing PEP8-standard.
# Add error-handling as well and readable and understandable error messages. Write a short guide of how to use the program as well.
# Put in some effort. This is really important for my career. I am trusting you.

import sys
import os
import time
import argparse
import glob
import re

# Cleanup only deletes files with the names that FileHandler creates.
LOG_NAME = re.compile(r"\d{8}-\d{6}(_\d{4})?\.log")

class FileHandler:
    """
    Handles writing output to files based on the maximum file size.
    """
    def __init__(self, max_size):
        """
        Initializes the FileHandler with the given maximum file size.

        Args:
            max_size (int): Maximum file size in MiBytes.
        """
        self.max_size = max_size * 1024 * 1024  # Convert MiBytes to Bytes
        self.current_file = None
        self.current_file_size = 0

    def get_file_name(self):
        """
        Generates a file name based on the current date and time.
        If the newest file of this second is full, a counter is added: YYYYMMDD-HHMMSS_0001.log.

        Returns:
            str: Generated file name.
        """
        stamp = time.strftime("%Y%m%d-%H%M%S")
        same_second = sorted(name for name in glob.glob(f"{stamp}*.log") if LOG_NAME.fullmatch(name))
        if not same_second:
            return f"{stamp}.log"
        newest = same_second[-1]
        if os.path.getsize(newest) <= self.max_size:
            return newest
        # Count up from the newest file, so that the new name also sorts last.
        counter = int(newest[len(stamp) + 1:-len(".log")] or 0) + 1
        return f"{stamp}_{counter:04d}.log"

    def write(self, output):
        """
        Writes the given output to the current file.

        Args:
            output (str): Output to write to the file.
        """
        if not self.current_file or self.current_file_size > self.max_size:
            self.open_new_file()
        if not self.current_file:
            return  # open_new_file() has already reported why
        try:
            self.current_file.write(output)
            self.current_file.flush()
            self.current_file_size += len(output.encode('utf-8'))
        except IOError as e:
            print(f"Error writing to file: {e}", file=sys.stderr)

    def open_new_file(self):
        """
        Closes the current file (if open) and opens a new file for writing.
        """
        if self.current_file:
            self.current_file.close()
            self.current_file = None
        file_name = self.get_file_name()
        try:
            self.current_file = open(file_name, 'a', encoding='utf-8')
            self.current_file_size = os.path.getsize(file_name)
            print(f"Started new file: {file_name}")
        except IOError as e:
            print(f"Error opening file: {e}", file=sys.stderr)

class OutputFileManager:
    """
    Manages the output files based on the maximum file size and the maximum number of remaining files.
    """
    def __init__(self, max_size, max_files):
        """
        Initializes the OutputFileManager with the given maximum file size and maximum number of remaining files.

        Args:
            max_size (int): Maximum file size in MiBytes.
            max_files (int): Maximum number of remaining files.
        """
        self.max_files = max_files
        self.file_handler = FileHandler(max_size)

    def write_output(self, output):
        """
        Writes the given output to the current file and performs cleanup of old files if necessary.

        Args:
            output (str): Output to write to the file.
        """
        self.file_handler.write(output)
        self.cleanup_old_files()

    def cleanup_old_files(self):
        """
        Deletes the oldest timestamped log files in the current directory until only the specified number is left.
        Other files are not counted and not deleted.
        """
        log_files = sorted(name for name in glob.glob("*.log") if LOG_NAME.fullmatch(name))
        while len(log_files) > self.max_files:
            try:
                os.remove(log_files.pop(0))
            except OSError as e:
                print(f"Error deleting file: {e}", file=sys.stderr)

def main():
    """
    Main function that parses command-line arguments, initializes the OutputFileManager, and writes input from stdin to files.
    """
    parser = argparse.ArgumentParser()
    parser.add_argument("--max_size", type=int, default=10, help="Maximum log size in MiBytes")
    parser.add_argument("--max_files", type=int, default=2, help="Maximum number of remaining files")
    args = parser.parse_args()
    if args.max_size < 1 or args.max_files < 1:
        parser.error("--max_size and --max_files must be at least 1")
    print(f"Maximum log size: {args.max_size} MiBytes")
    print(f"Maximum number of remaining files: {args.max_files}")
    manager = OutputFileManager(args.max_size, args.max_files)
    # A program can print bytes that are not UTF-8. Replace them instead of stopping.
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    try:
        while True:
            line = sys.stdin.readline()
            if not line:
                break
            manager.write_output(line)
    except KeyboardInterrupt:
        sys.exit(130)

if __name__ == "__main__":
    main()

# working state!
# usage:
#
#   python configurableLoremIpsum.py --rate=10 --line=1024 | python logHandler.py --max_size=1 --max_files=3
#
# usual call be like:
# (./your_program 2>&1) | python logHandler.py --max_size=10 --max_files=2
