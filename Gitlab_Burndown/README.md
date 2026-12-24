# GitLab milestone burndown

`main.py` draws a Jira-style burndown chart (PNG) for one GitLab milestone, from the time tracking data of its issues.
The chart shows remaining hours, an ideal line, spent hours and estimated hours (scope) per UTC day.

![Burndown chart for 2026-01-09 to 2026-01-27: scope rises from 36 to 122 hours, spent from 12 to 52 hours, remaining and ideal stay at zero](burndown_4k.png)

## Usage

You need Python 3 and a token with `read_api` access.

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
export GITLAB_TOKEN="<token>"
```

Give the milestone URL. The script takes the server URL from it.

```bash
python3 main.py \
  --milestone-url "https://git.example.com/group/project/-/milestones/12" \
  --output burndown.png
```

Or give the project and the milestone number:

```bash
export GITLAB_URL="https://git.example.com"
python3 main.py --project group/project --milestone-iid 12
```

| Option | Default | Effect |
| --- | --- | --- |
| `--base-url` | `GITLAB_URL` or `CI_SERVER_URL` | Server URL. It has priority over the host in the milestone URL. |
| `--token` | `GITLAB_TOKEN` | Access token. |
| `--output` | `burndown.png` | PNG file. |
| `--width`, `--height` | `2400`, `1350` | Size in pixels. Use `3840` and `2160` for 4K. |
| `--dpi` | `200` | Resolution. |
| `--verbose` | off | Progress messages on stderr. |

The chart starts at the milestone start date and ends at the due date.
Without a start date, it starts at the oldest issue.
Without a due date, it ends today or at the last issue update, whichever is later.

## Tests

```bash
python3 -m unittest discover -s tests
```

## Known limits

- The script reads only the issues that are in the milestone now. It does not rebuild earlier scope changes.
- It reads time changes from the text of GitLab system notes. If some notes are missing, the totals can differ from GitLab.
- If an issue has no such notes, its current totals count from the day the issue was created.
- It books spent time on the date of the note, not on the "spent at" date.
- It uses the GitLab units: `1d` is 8 hours, `1w` is 40 hours and `1mo` is 160 hours.
- Closed issues count as 0 remaining hours.

## Recorded run

This output is from an earlier run. The current script prints different key names.
The chart above shows 0 remaining hours, but this run reported 70.

```text
project: research/wheelondisplay_medical2026
milestone: 1 — Implementation
horizon_utc: 2026-01-09 .. 2026-01-27 (inclusive)
issues: 13
estimated_hours_end: 122.00
spent_hours_end:     52.00
remaining_hours_end: 70.00
png: burndown_4k.png
```

## Copyright

GPLv3; mail@marcelpetrick.it; zero warranty
