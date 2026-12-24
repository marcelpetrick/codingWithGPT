# License Manifest Summary

This script counts the licenses in a Yocto-style `*.license.manifest` file.
It shows which licenses an image contains and how many components use each one.

## Usage

You need Python 3. The script uses only the standard library.

```bash
python3 main.py path/to/file.manifest
python3 main.py path/to/file.manifest --width 120 --show-ambiguous 0
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--width` | terminal width | Output width in columns. The script ignores values of 40 or less. |
| `--show-ambiguous` | `25` | Number of ambiguous entries to print (`0` = all) |

The input has one block per package, with a blank line between blocks:

```text
PACKAGE NAME: foo
PACKAGE VERSION: 1.2.3
RECIPE NAME: foo
LICENSE: MIT & GPL-2.0-or-later
```

## How it chooses a license

The script chooses **one license per package name**, in this order:

1. `MIT`
2. `GPLv2` (`GPL-2.0*`)
3. `LGPLv2`, `LGPLv2.1`, `LGPLv3`
4. Otherwise, the first license in the text

## Output

The report shows the number of components, a bar chart per license, percentages and the ambiguous entries.
[distribution.md](distribution.md) is a recorded report for 840 components. An older version made it, which shows `GPL-3.0-or-later` as `GPL-3.0-`.

Run the unit test with `python3 -m unittest`.

## Exit codes

| Code | Meaning |
| ---- | ------- |
| `0` | No ambiguous entries |
| `1` | Ambiguous or problematic entries found |
| `2` | File error (missing, unreadable or without package entries) |

## Known limits

- The preference order also applies to `&` expressions, where all the licenses apply. Do not use the result as a legal check.
- A single `LICENSE` line with several non-preferred licenses is not reported as ambiguous.
- The directory contains no sample manifest.
