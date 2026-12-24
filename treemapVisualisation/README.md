# Treemap visualisation

This script draws monthly expenses as a treemap, so you see at a glance which items cost the most. The area of a tile shows the amount. The colour goes from green (lowest) to red (highest).

<img src="monthly_expenses_treemap.png" width="700" alt="Treemap of monthly expenses: Rent 1200, Kids 900, Food 1000, Car 200 and Clothes 100 euros">

## Usage

You need Python 3, `matplotlib` and `squarify`. Run these commands in this directory:

```sh
pip install -r requirements.txt
python main.py
```

The script writes `monthly_expenses_treemap.png` (300 dpi) to the current directory. It overwrites an existing file with that name. Then it opens a plot window.

To show your own data, edit the `labels` and `values` lists in `main.py`. There are no command line arguments.

## Known limits

- `requirements.txt` pins no versions. A newer matplotlib can break the `cm.get_cmap` call in `main.py`.
- If all values are equal, the colour calculation divides by zero.
