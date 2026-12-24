import re
import sys
import subprocess

def extract_ticket_number(commit_msg):
    # Try to find a ticket number (e.g. #123) in the commit message
    match = re.search(r'#(\d+)', commit_msg)
    # If found, return it, otherwise return an empty string
    return match.group(1) if match else ''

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

def get_commit_info(commit_range):
    # Run 'git log --oneline' command
    result = subprocess.run(['git', 'log', '--oneline', '--no-decorate', commit_range, '--'],
                            capture_output=True, check=True)

    # Not splitlines(): it also splits at characters such as form feed inside a subject.
    # Not text=True: it changes a bare CR inside a subject to a newline.
    output_lines = [line for line in result.stdout.decode().split('\n') if line]
    for line in output_lines:
        commit_hash = line.split()[0]
        commit_msg = subprocess.run(['git', 'log', '--format=%B', '-n', '1', commit_hash],
                                    capture_output=True, check=True).stdout.decode()
        ticket_number = extract_ticket_number(commit_msg)
        if ticket_number:
            print(f'{process_line(line)} ({ticket_number})')
        else:
            print(process_line(line))

if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(f'Usage: {sys.argv[0]} COMMIT_RANGE', file=sys.stderr)
        sys.exit(1)

    try:
        get_commit_info(sys.argv[1])
    except FileNotFoundError:
        sys.exit('Error: git is not installed or not on PATH')
    except subprocess.CalledProcessError as error:
        sys.exit(error.stderr.decode(errors='replace').strip())

# call from the repo which should be examined like
#
# $ python3 ../repo/gitLogCleaner/gitLogPreparator.py v1.12.0..v1.12.1
# adapted for the release (12345)
# two different types in the conditional expressions.
# API update v3.14.15 (23456)
# Major new feature (26789)
# Minor feature (18992)
# [..]
