# Manjaro stable update frequency

This project measures how often Manjaro stable updates arrive, and where packages wait between Arch and Manjaro stable.
It answers the question: are the updates slower, or did they stop?

**Verdict as of 2026-10-22:** Manjaro stable was paused, not slower. The freeze started on 2026-09-07 and had no announced end date.

- [One-pager (PDF)](onepager.pdf): update gaps, builds per week, branch lag and upstream release rhythm on one A4 page.
- [REPORT.md](REPORT.md): results, sources, branch advice and the "Resume here" steps.
- [review_20261022.md](review_20261022.md): the review findings and their status.

## Requirements

- `measure_local_waves.sh`: Bash, GNU `date` and a pacman log.
- `measure_branch_lag.sh`: Bash, `curl`, `tar`, `gawk` and network access to the mirrors.
- `make_onepager.py`: Python 3.8 or later. The PDF needs `chromium` or `google-chrome-stable`.

## Run

Run the commands in this directory.
To rebuild the page from the recorded data, run `python3 make_onepager.py --today 2026-10-22`.

The next three commands refresh the data and replace the recorded page:

```sh
./measure_local_waves.sh > data/local_waves_$(date +%Y%m%d).txt
./measure_branch_lag.sh > data/branch_lag_$(date +%Y%m%d).txt
python3 make_onepager.py
```

| Command | Arguments and variables |
|---|---|
| `./measure_local_waves.sh [MIN_PKGS] [LOGFILE]` | Defaults: `200` upgraded packages per day, `/var/log/pacman.log` |
| `./measure_branch_lag.sh [pkg ...]` | `MANJARO_MIRROR`, `ARCH_MIRROR` replace the default mirrors |
| `python3 make_onepager.py [--today YYYY-MM-DD] [--no-pdf]` | `--today` defaults to the current date |

The page uses the newest `data/local_waves_*.txt` and `data/branch_lag_*.txt`.
You maintain these files by hand:

- `data/stable_announcements.csv`: the stable announcements from the forum.
- `data/status.json`: the freeze, the reasons and the recommended action.
- `data/upstream_calendar.csv`: the upstream releases.

## Known limits

- `make_onepager.py` overwrites `onepager.html` and `onepager.pdf`.
- Without a browser, the script writes the HTML and then stops with an error.
- The package table shows only the names in `LAG_PACKAGES`. Other measured packages, for example `linux73`, do not appear.
- The kernel package names are fixed in the defaults of `measure_branch_lag.sh` and in `LAG_PACKAGES` of `make_onepager.py`. Change them for newer kernels.
- The page text always says "≥ 200 upgrades", also when you use a different `MIN_PKGS`.
