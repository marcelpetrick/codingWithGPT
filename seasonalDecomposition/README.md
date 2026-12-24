# Seasonal decomposition of monthly data

This script splits a monthly time series into trend, seasonal and residual parts. It shows the long-term direction behind the repeating yearly pattern.

## Usage

Requirements: Python 3 with `matplotlib`, `pandas` and `statsmodels`.

```sh
pip install matplotlib pandas statsmodels
python seasonalDecomposition.py
```

The script opens one window with four plots: original data, trend, seasonal part and residual part. It uses the additive model of `seasonal_decompose`.

## Configuration

Edit these values in `seasonalDecomposition.py`:

- `data`: the list of monthly values. It now holds 36 example values.
- `start='2020-01-01'`: the start of the date range.
- `model='additive'`: the decomposition model.

The comments in the script also explain smoothing methods and the three parts in simple words.

## Known limits

- The data is part of the code. The script reads no file and takes no arguments.
- The script saves no plot and no result file.
- There is no requirements file.
