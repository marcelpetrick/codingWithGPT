# credentialSafetyUsabilityMatrix

A chart that compares five ways to keep credentials out of a Git repository. It shows developer usability against key safety, to help you select a method.

![Scatter chart of usability (x) against safety (y) for five credential storage techniques](usability_vs_safety_matrix.png)

| Technique | Usability (1-5) | Safety (1-5) |
|---|---|---|
| Environment variables | 4 | 4 |
| Separate file outside the repository | 3 | 4 |
| Git ignore file | 5 | 3 |
| Encrypted secrets file | 2 | 5 |
| Secrets manager service | 2 | 5 |

The scores are judgements, not measurements. The comments in the script give the reason for each one.

## Usage

Requirements: Python 3.10 or later and `matplotlib`.

```sh
pip install -r requirements.txt
python3 credentialSafetyUsabilityMatrix.py
```

The script writes `usability_vs_safety_matrix.png` to the current directory and overwrites an existing file. It opens no window. To change the chart, edit the `techniques` and `offsets` lists. Both lists need the same number of entries, else the script stops with an error.

"Encrypted secrets file" and "Secrets manager service" have the same scores. The script draws them as a small dot on a large dot. The committed picture above is older and shows only one dot.
