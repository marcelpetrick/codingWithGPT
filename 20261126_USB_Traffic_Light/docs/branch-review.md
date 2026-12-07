# Branch review

Base `origin/master` at `b9ddb0e`. Reviewed head `1d3f7c0`.
The project diff contains 21 files and 2,262 additions. The review covers only this project.

## Plan

1. Trace the status, USB, and release paths. Allow 10 minutes.
2. Reproduce each confirmed failure and add a test. Allow 10 minutes.
3. Fix confirmed findings and commit by requirement. Allow 20 minutes.
4. Verify a clean checkout and publish the approved commits. Allow 10 minutes.

## Status

| Time (CET) | Result |
| --- | --- |
| 17:12 | Found the merge base and read the project changes. |
| 17:13 | The monitor was running. The attached light reported green. |

## Resume here

Run the tests and release checks in [README.md](../README.md).
Inspect the reviewed changes with `git diff b9ddb0e...HEAD -- .`.

## Findings

| Rank | Severity | Category | Location at reviewed head | Finding | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | HIGH | Code | `agent_status.py:159` | A thread could vanish during a scan and hide a blocker already read. Malformed replies or repeated cursors could stop the scan. | Fixed in `11b59ed`. The regression tests preserve known red and yellow states. |
| 2 | MEDIUM | Code | `traffic_light.py:17` | Two units with one descriptor marker can share a by-ID symlink. The controller could select the wrong unit. | Fixed in `86383e6`. The fixture checks both ambiguity and explicit USB port selection. |
| 3 | MEDIUM | Code | `agent_status.py:256` | A stopped monitor left an old green or red signal on the light. | Fixed in `dcb7901`. The tests cover an interrupt, termination signal, dry run and absent device. |
| 4 | MEDIUM | Architecture | `tools/build_release.py:42` | A release build could include untracked notes or rules from the checkout. | Fixed in `2b3fba9`. The archive fixture confirms that both untracked files stay out. |
| 5 | MEDIUM | Architecture | `.github/workflows/check.yml` | GitHub discovers workflows at the repository root. The current project-local workflow only runs in a standalone repository. | Fixed on 2026-12-07. The workflow is now `.github/workflows/usb-traffic-light.yml` at the repository root. |

[GitHub workflow discovery](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows)

## Follow-up and verification

| Time (CET) | Result |
| --- | --- |
| 17:15 | Reproduced the Codex partial-read failure and the device-selection gap. |
| 17:17 | Fixed the four project findings and ran the clean-clone gate. |
| 17:20 | Added monitor version 0.2.0 and the display counts in `e8d6983`. |
| 17:21 | Verified that a reconnect adds a new display period in `65d496a`. |
| 17:21 | Repeated the full check from a clean checkout at `65d496a`. |

The clean checkout passed 36 tests. Coverage measured 296 of 296 executable lines.
The tests caught all 11 mutations. One mutant exposed a missing failed-write assertion, which the updated test caught.
The archive check passed both packaged entry points and SHA-256 verification.
The live dry run queried the four profiles and printed version 0.2.0 with one planned green period.
A separate process still owns the current monitor session on the host. Restart it to use the new code.

## Verdict

The fixes inside the project pass local verification. Hosted CI needs a root workflow.
The GitHub README link needs publication of the local commits.

## Second review

Base `origin/master` at `b9ddb0e`. Reviewed head `fc83c42`.
The project diff contained 23 files and 2,682 additions.

| Rank | Severity | Category | Location at reviewed head | Finding | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | MEDIUM | Code | `agent_status.py:217` | A failed quota refresh discarded a recently verified block and could turn red to green before reset. | Fixed in `bf702dc`. The tests cover a failed refresh, the window reset and the cache age limit. |
| 2 | MEDIUM | Code | `agent_status.py:315` | An interrupt during the first USB write could leave a color on because cleanup required a completed write. | Fixed in `bf702dc`. The test interrupts the first write and confirms the off command. |

The Codex schema from the installed client confirmed the wait flags and quota-limited goal states.
Both regression tests failed at the reviewed head.
The clean checkout at `bf702dc` passed 39 tests and covered 299 of 299 executable lines.
The tests caught all 13 mutations. The release archive and its checksums passed.
The live dry run printed version 0.2.1 and queried both Claude and both Codex profiles.
The hosted CI and GitHub publication decisions remain open.

## Field fix 2026-12-04

| Time (CET) | Result |
| --- | --- |
| 09:15 | The light stayed off. The monitor showed `codex-dmo=unavailable` and once `claude-dmo=unavailable`. |
| 09:17 | Found the cause. The DMO Codex App Server has not run since 1 December, so its socket is missing. |
| 09:18 | A missing socket raised an error. The monitor booked it as unavailable, and unavailable forces the light off. |
| 09:20 | Version 0.2.2 treats a missing socket or a refused connection as no threads. 41 tests passed, 303 of 303 lines covered, all mutations caught. |
| 09:21 | The dry run showed `codex-dmo=idle` and red. The red is real: the Codex five-hour quota is at 100%. |
| 09:30 | Version 0.2.3 allows 10 s for the Claude CLI call. Moved the stale `~/.claude-dmo/.claude.json` aside. |
| 09:35 | Claude Code 2.1.336 and Codex 0.174.0 are the latest releases. The Codex schema has every field and value the monitor reads. |
| 09:38 | Version 0.2.4 shows red for a reached Codex spend control. 42 tests passed, 306 of 306 lines covered, 13 mutations caught. |
| 09:40 | Restarted the monitor on 0.2.4. It showed red for the Codex quota. |
| 12:25 | The owner saw steady light for `flash 0.5 yellow` and `flash 2 red yellow green`. |
| 12:35 | `flash` now blinks in software. 44 tests passed, 317 of 317 lines covered, 15 mutations caught. |
| 13:00 | Monitor 0.3.0 blinks yellow for a waiting agent, also beside steady red. The tests came first and failed. |
| 13:05 | 50 tests passed, 335 of 335 lines covered, 19 mutations caught. A new test found a dry-run blink write before the commit. |
| 13:06 | On the live light, yellow switched about every 0.5 s while an agent waited. The light went off at SIGTERM. |

The `claude-dmo=unavailable` reading did not come back in five later calls. Each call took less than 0.1 s.
The likely cause is a slow first CLI start after login that went over the 4-second limit.
The replug test for USB-04 passed: the node now has the `uaccess` tag and the account ACL.
