# LinkedIn Learning Evaluator

This script reads a copy of your LinkedIn Learning history and adds up the run time of all courses.
It prints each course title with its minutes, then the total.

## Usage

You need Python 3. The script uses only the standard library.

```bash
python3 linkedinLearningEvaluator.py                # reads learningHistory.txt
python3 linkedinLearningEvaluator.py myHistory.txt  # reads another file
```

The script looks for a `Course:` line with the run time on the next line (`1h 6m`, `27m` or `2h`):

```text
Course: Difficult Situations: Solutions for Managers
1h 6m
```

## Recorded result

[accumulation.txt](accumulation.txt) is the recorded output for [learningHistory.txt](learningHistory.txt): 200 courses, **9009 minutes** in total.

## Known limits

- The script skips a course if the next line is not a run time. It prints the number of skipped courses to stderr. In `learningHistory.txt`, 200 of 201 courses count.
- Titles stay as they are in the input, including HTML entities such as `&amp;#39;`.
- The default file name is relative to the current directory.

## License

This project is licensed under the GNU General Public License v3.0. See the [LICENSE](../LICENSE) file for details.

## Author

Marcel Petrick - mail@marcelpetrick.it
