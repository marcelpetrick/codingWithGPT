# Annual Progress Calculator

A Python script that prints how much of the year has passed, in percent. It takes leap years into account.

<img src="logo.png" alt="Logo: a tree with multicolored leaves and a sun, inside a ring of numbers" width="240">

## Usage

You need Python 3. The script uses only the standard library.

```bash
python annualProgress.py               # today
python annualProgress.py -date 31.12.  # a date in the current year, format DD.MM.
python annualProgress.py -tests        # run the built-in unit tests
```

The output is one percentage with one decimal.

## Known limits

- `-date` always uses the current year. `29.02.` fails in a year that is not a leap year.
- Only full days that have passed count. 1 January gives `0.0%`.
- A wrong date format stops the script with a Python traceback.

## Development

Developed by Marcel Petrick - mail@marcelpetrick.it

## License

This project is licensed under the GNU General Public License v3.0 - see the [LICENSE](../LICENSE) file for details.

## Contributions

Contributions are welcome.
