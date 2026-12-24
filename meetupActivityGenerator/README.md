# Meetup activity generator

A chart generator for the participation in real or virtual meetups: learning for fun and profit.
It counts the dated entries in one folder and draws a bar chart with one bar per month.

## Usage

1. Install matplotlib: `pip install -r requirements.txt`
2. Run `python3 meetupActivityGenerator.py /path/to/your/folder`. Without a path, the script reads the current directory.

The script writes `output.png` to the current directory.
Each entry in the folder needs a date `YYYYMMDD` in its name, for example `20230531_topic`.

## Output 20231227

![Red bar chart of visited meetups per month from 2020-02 to 2023-12, with a peak of 11 in 2023-11](output20231227.png)

## Output 20230531

![Red bar chart of visited meetups per month from 2020-01 to 2023-05, with a peak of 9 in 2023-05](output20230531.png)

## Known limits

- The script overwrites `output.png` without a question.
- The script counts files too, and it takes the first eight digits anywhere in a name.
- The script stops with an error message if no name contains a date.
