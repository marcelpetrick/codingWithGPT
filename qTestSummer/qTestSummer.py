# Helper to determine the totals for passed, failed, .. tests when running `make check`.
# Run cat make_check.txt | grep Totals | python3 qTestSummer.py

import sys
import re

TOTALS = re.compile(r'Totals: (\d+) passed, (\d+) failed, (\d+) skipped, (\d+) blacklisted, (\d+)ms')

def process_input(input_string):
    found = 0
    total_passed = 0
    total_failed = 0
    total_skipped = 0
    total_blacklisted = 0
    total_runtime = 0

    for line in input_string.split("\n"):
        if line:  # check if line is not empty
            # Only Totals lines count; a file name prefix (grep over files) is fine
            match = TOTALS.search(line)
            if match:
                numbers = match.groups()
                found += 1
                total_passed += int(numbers[0])
                total_failed += int(numbers[1])
                total_skipped += int(numbers[2])
                total_blacklisted += int(numbers[3])
                total_runtime += int(numbers[4])

    if not found:
        sys.exit("Error: no 'Totals:' line in the input.")

    print(f"Totals: {total_passed} passed, {total_failed} failed, {total_skipped} skipped, {total_blacklisted} blacklisted, {total_runtime}ms")

# Read from stdin
if __name__ == "__main__":
    sys.stdin.reconfigure(errors="replace")  # test logs may hold raw bytes
    input_string = sys.stdin.read()
    process_input(input_string)
