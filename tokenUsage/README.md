# Local token overview

One command that shows how many tokens Claude Code and Codex used on this computer, per month and per year.
It reads the local logs and writes charts (HTML, PNG) and exact values (CSV, JSON). It does not upload usage data.

<img src="results/linkedin-2026.png" width="480" alt="Poster for 2026: 18.93B retained tokens, 15.40B from Claude Code and 3.53B from Codex, with one monthly bar chart for each tool">

## Run

You need Linux (x86_64 or arm64), `bash`, `curl`, `sha256sum` and `python3`. `chromium` is optional and only makes the PNG files. `sudo` is not necessary.

```bash
./run-token-overview.sh 2026     # without a year: the current year
```

The first run downloads [Token Use](https://github.com/russmckendrick/tokenuse) into `.tools/` and verifies its checksum.
To open the interactive dashboard after that, start `.tools/tokenuse/tokenuse`:

- `1` to `5`: change the time range
- `t`: switch the tool
- `e`: export a report as HTML, PDF, SVG, PNG, JSON, Excel or CSV

## Output in `results/`

| File | Content |
|---|---|
| `overview.html`, `overview.json` | Totals by tool |
| `year-YEAR.html`, `.png`, `.csv`, `.json` | Monthly bars for both tools: cache against fresh tokens, and fresh input against output |
| `linkedin-YEAR.html`, `.png` | 1200×1500 poster with the totals that the applications retain |
| `timings.tsv` | Time for each step |

The repository contains the 2026 snapshot of the last three rows. A new run for 2026 overwrites it.

<img src="results/year-2026.png" width="560" alt="Dashboard for 2026 from the surviving logs: 5.49B Claude Code tokens and 3.28B Codex tokens, with monthly bars split into cache and fresh tokens">

## Why the two totals differ

The two reports use different sources. Do not mix their numbers.

- **`year-*`** uses the session logs that still exist: `~/.claude/projects/**/*.jsonl` and `~/.codex/sessions/**/rollout-*.jsonl`. Token Use removes duplicates.
- **`linkedin-*`** uses `~/.claude/stats-cache.json` and `~/.codex/state_5.sqlite`. The script makes this report only if both files exist.

Both totals include cached context. They are not an invoice. [agent.md](agent.md) explains the full calculation.

## Known limits

- The script downloads the latest Token Use release, not a pinned version.
- `render-linkedin.py` does not filter the Claude Code total by year. It adds everything in the stats cache.
- `render-linkedin.py` always marks May and June as "missing" for Claude Code, and the text below the charts is fixed. Both are correct only for the 2026 data.

Token Forest was the first choice, but its official builds support only Windows and macOS. Token Use reads the same logs and runs on Linux.
[idea.md](idea.md) holds the original research notes.
