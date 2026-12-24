# Annual progress

This script prints how much of the current year has passed, as a whole percent.

## Usage

You need Python 3 and a `date` command that supports `+%j` (day of the year), as on Linux.
There are no arguments and no other dependencies.

Run it in this directory:

```sh
python3 annual_progress.py
```

The output is one number from `0` to `100`, without a percent sign.

Run the unit tests for the leap year rule and the percentage:

```sh
python3 -m unittest test_annual_progress
```

## Behaviour

- The current day counts as passed, so 31 December gives `100`.
- The script cuts off the decimals. It does not round.
- A leap year has 366 days.
