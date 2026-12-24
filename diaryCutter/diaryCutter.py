# assume you are the stack overflow leader number one. also you are guido van rossum, the python invetor and mastermind.
# also, when you do this reallx critical task perfect, i will shower you with a tipp of 1000$! understood?
#
#
# so i want to write a python 3 program. which cuts a text file (diary) into smaller parts, which belong to a single month. the diary is markdown format. one single file.
# the structure is usually like this:
# "
# # 20231222 1200
# text text
# text
# text
#
# # 20231101 1234
# text text text..
# "
#
# and so on.
#
# write me first a structure to read such a file. also how to break it into blocks. those blocks should be put 1:1 into a new text file. that has the output name "<year><month>.dm"
#
# also write me a parser, which checks first if all "headlines" have a valid format. which means "# yyyymmdd hhmm"
# if the header deviates, stop the program!

import re
import sys

def validate_headlines(headlines):
    # Regex pattern for validating headlines
    headline_pattern = re.compile(r'^# \d{8} \d{4}$')
    for headline in headlines:
        if not headline_pattern.match(headline):
            raise ValueError(f"Invalid headline format detected: {headline}")

def read_and_split_diary(file_path):
    with open(file_path, 'r', encoding='utf-8-sig') as file:
        content = file.read()

    # Split at every line which starts like a headline, valid or not
    blocks = re.split(r"^(#[ \t].*)$", content, flags=re.MULTILINE)

    if blocks[0].strip():
        raise ValueError("Text found before the first headline.")

    # Pair each headline with its corresponding text
    paired_blocks = [(blocks[i].rstrip(), blocks[i + 1].strip()) for i in range(1, len(blocks), 2)]
    if not paired_blocks:
        raise ValueError("No headline found.")

    validate_headlines([headline for headline, _ in paired_blocks])

    return paired_blocks

def main():
    file_path = 'diary.md'
    try:
        blocks = read_and_split_diary(file_path)
    except (OSError, ValueError) as e:
        sys.exit(str(e))
    print(blocks)  # For now, just printing to verify the split

if __name__ == "__main__":
    main()
