# Churn versus complexity

This script counts how often each file changed in the last N commits of a Git repository. It also gives each file a complexity score and plots both values. Files that are high on both axes are candidates for refactoring.

![Scatter plot of churn against cognitive complexity, one labelled red point for each file, most points crowded near the bottom left](churnVsComplexity.png)

## Usage

Requirements: Python 3, `git`, `matplotlib` and a desktop session for the plot window.

```bash
pip install matplotlib
python3 churnVsComplexity.py --path=/path/to/git/repo --ncommits=1337 --rateQmlDifferently
```

| Argument | Default | Meaning |
|---|---|---|
| `--path` | `.` | Root directory of the Git repository |
| `--ncommits` | `20` | Number of last commits to analyze |
| `--rateQmlDifferently` | off | Use a separate score for `.qml` files (UI elements, bindings, signal handlers) |

Give at least one argument. Without arguments, the script only prints the usage text.

## Output

The terminal shows one line for each file, sorted from the fewest to the most changes:

```
ui/SystemSettings.qml: 2 changes, Cognitive Complexity: 10
src/KeySimulator.h: 2 changes, Cognitive Complexity: 15
ui/LabeledDelegate.qml: 3 changes, Cognitive Complexity: 20
```

The script saves the plot as `churnVsComplexity.png` (300 dpi) in the current directory, then shows it. Scroll to zoom. Click a point to print the file details.

## Known limits

- The score is a simple heuristic, not a full cognitive complexity analysis. It adds points for lines that contain words such as `if`, `for` or `case`, also inside other words.
- All file types are scored, including text files such as `LICENSE`.
- The nesting level goes up at `{` or a final `:`, but goes down only at `}`. Scores for Python files are therefore too high.
- Deleted or renamed files give a warning and score 0.
- A `--path` below the repository root does not find the files.
- A run in this directory overwrites the example picture.

More ideas are in [WISHLIST.md](WISHLIST.md).
