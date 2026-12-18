# Parallel mini trigger

Verdict: The installed CLIs support the required command options. Both Codex account catalogs list GPT-6 Luna.

## Plan

1. Check local harness names and current low-cost models at 08:55 CET.
2. Add the parallel launcher and README instructions at 08:56 CET.
3. Check failure handling, run all four requests, and check usage records.
4. Commit the script, README, and this document together.

## Status

| Time (CET, 2026-12-18) | Result |
| --- | --- |
| 08:55 | Found `claude-dmo` and `codex-dmo` in Zsh. The running tokenUsage2 reads saved CLI sessions. |

## Results

| Time (CET, 2026-12-18) | Result |
| --- | --- |
| 08:56 | All four requests succeeded. Claude took 2.36 s, Claude DMO took 2.74 s, Codex took 3.23 s, and Codex DMO took 4.28 s. |
| 08:56 | The failure test reported a provider error and a timeout. Both other checks finished. The script returned 1. |
| 08:57 | Found all four requests in the tokenUsage2 archive. The Claude quota snapshots still had timestamps from December 17. |
| 08:58 | Added startup output for the selected models and shared prompt. |

The live run confirmed `claude-haiku-5-5` and `gpt-6-luna` in the tokenUsage2 archive.
The new terminal command uses Konsole, which is installed on this machine.

## Quota follow-up

The morning batch recorded all four usage events per account. Claude quota
snapshots still held the previous day's values. A stream probe returned fresh
5-hour and weekly data for both Claude accounts. The V2 trigger now imports
the measured quota events so the dashboard can refresh both quota columns.

The local 0.16.3 deployment passed all 12 pipeline stages. The verification
run completed all four requests and imported both Claude profiles' quotas.
Both 5-hour windows reported 0% used and a reset at 13:50 CET.

## Resume here

Run `python3 codex_and_claude_code_mini_trigger_v2.py --help` to check the interface.
Run `python3 codex_and_claude_code_mini_trigger_v2.py` to start the four requests again.
Run `git status --short` to check the worktree.
