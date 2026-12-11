# Round v7c: Rust tasks (plan, 2026-12-09)

Living document of this round. It holds the verdict so far, the plan with times, the rule, the status and a
"Resume here" section. Base: round v7b (`ROUND_2026-12-07b.md`), same box, same tags, same harness.

## Verdict so far

**Final (12-11 17:00, arm rs1209 complete, 27 of 27 sessions, n=3, C5 done):**

| task | Qwen4 `-mtp0` | Qwen3.6 (control) | KAT |
|---|---|---|---|
| rsexpr | 3/14 (21%), 600 s, 3/3 timeouts | 4/14 (29%), 56 s | **6/14 (43%), 68 s** |
| rspool | **14/14 (100%)**, 536 s | 9/14 (64%), 105 s | 10/14 (71%), 128 s |
| rsini | 0/14, 600 s, 3/3 timeouts | 0/14, 600 s, 2/3 timeouts | **10/14 (71%), 305 s** |

Median hidden checks and median wall time per task.

1. **KAT is the model for Rust.** By rule 4 it is better on rsexpr and rsini. It finished all 9 sessions, with no timeout.
2. **Qwen4 is better only on rspool** (100% vs 71%). On rsexpr and rsini it writes the code only inside its thinking (90k–190k characters) and makes no edit before the 600 s limit. Its score is then the score of the untouched crate.
3. **Design goal (rule 3) is met on all three tasks:** no model is at 100% on all of them, and the control and KAT are below 100% on each task.
4. The misses are the designed traps: `^` vs unary minus, `i64::MIN`, checked overflow, char positions (rsexpr); full-queue blocking and `shutdown_now` (rspool); escapes, continuation lines, duplicate keys (rsini).
5. Not tested: a 1200 s session limit for Qwen4, and the Ollama 0.40.22 effort levels. Both are "after the round" items (owner decides).

## The task (owner, 12-09 16:12)

1. Write Rust programming tasks that a weak model cannot fully solve ("a bit complicated").
2. Run the three models of the field against them: Qwen4 (`claude-ol-qwen4`), Qwen3.6 (control), KAT (default alias).
3. Review the Rust results and update the documentation.

## Design of the tasks

Three tasks, each a small cargo crate, standard library only (builds offline in seconds). Each task has the same
parts as the v7b tasks: a prompt, a crate with failing visible tests, 14 hidden checks (`score.py`), and a
reference solution. The visible tests check only part of the specification in the doc comments. The traps
are in the part that the visible tests do not check.

| task | Rust area | what the crate does | traps for a weak model (hidden checks) |
|---|---|---|---|
| `rsexpr` | parsing, checked arithmetic | an `i64` expression evaluator (Pratt parser): `+ - * / % ^`, unary minus, parentheses, variables | `^` is right-associative and binds tighter than unary minus (`-2^2 = -4`); every operation is checked (overflow is an error, never a panic); `-9223372036854775808` must parse; error positions are char indices, not bytes (UTF-8 input) |
| `rspool` | concurrency, ownership | a fixed-size thread pool with tickets, a bounded queue, graceful and immediate shutdown | jobs must run in parallel (no lock held while a job runs); a panicking job must not kill its worker; drop must finish queued jobs and must not deadlock; `try_submit` on a full queue gives the job back; `shutdown_now` cancels queued tickets |
| `rsini` | lifetimes, zero-copy | an INI parser that borrows from the input (`Cow<'a, str>`) | values without escapes must be `Cow::Borrowed`; escapes and quoted values; comments not inside quotes; line continuation; duplicate keys (`get` = last, `get_all` = all in order); case-insensitive sections; errors with the line number |

Each hidden check runs as its own test binary call with a 20 s timeout, so a deadlock fails one check and
does not stop the scorer. A crate that does not compile scores 0.

## Plan

| step | what | est. | status |
|---|---|---|---|
| C0 | plan and rule (this file), committed before any task exists | 15 min | done 16:13 (128010e) |
| C1 | write the three tasks (crate, visible tests, hidden checks, reference solution, prompt) | 1.5 h (laptop) | done 16:23 (67cbdcc, a4671df, e04c338) |
| C2 | calibration test (`test_fixtures_v7c.py`): reference green and 14/14; untouched red and ≤ 40% | 15 min | done 16:23 (5c715e1) |
| C3 | smoke: one session of the control on one task, to prove the harness path (not booked) | 10 min (box) | done 12-09 16:33 |
| C4 | arm **rs1209**: Qwen4 `-mtp0` (deviation 16:37, see status), control, KAT; three tasks; n=3; thinking on; s15 round-robin | ~1.5 h (box) | done 12-11 17:02 (27/27) |
| C5 | read every FAIL and every low score (suspect the harness first); report section; verdict; review | 45 min | done 12-11 17:00 |

## The rule (fixed before the data, 12-09)

1. **Task:** a task counts only after calibration: the reference solution is green and scores 14/14; the untouched crate is red and scores at most 40%.
2. **Scoring:** as in v7b: median share of hidden checks, n=3, 600 s session limit, thinking on. Results per task; no new combined ranking with the old tasks.
3. **"Not fully solvable by a weak model"** (design goal, checked after the data): a task meets it if at least one of control and KAT has a median below 100%. A task that all three models solve at 100% is recorded as "too easy" and is not used to rank.
4. **"Better":** a model is better on a task if its median is more than 3 points higher. "Faster" by `v7lib.faster`.
5. Same client (Claude Code 2.1.337, pinned), same Ollama (0.40.21), box idle, results committed after each stage and copied to `~/bench-backup-v7b/`.

## Status

| time | step | result |
|---|---|---|
| 12-09 16:12 | C0 | owner asked for Rust tasks, a run of the three models, and a review |
| 12-09 16:13 | C0 | plan and rule committed (128010e), before any task or data |
| 12-09 16:15–16:21 | C1 | three tasks written. Calibration: rsexpr ref 14/14, untouched 3/14 (21%); rspool 14/14, 4/14 (29%); rsini 14/14, 0/14. All three untouched crates are red |
| 12-09 16:21 | C2 | rspool reference: 6 of 6 parallel runs 14/14 (no flaky concurrency check). Builds take ~0.2 s (checked: no shared target dir) |
| 12-09 16:23 | C2 | calibration test `test_fixtures_v7c.py` 6/6 green (5c715e1) |
| 12-09 16:25 | C3/C4 | `c7-chain.sh` started: smoke (control, rsini), then arm rs1209 |
| 12-09 16:33 | C3 | **smoke done:** control on rsini PASS (visible green), hidden **5/14**, 495 s. Harness path works. `idle.sh` then waited for the smoke's control (keep-alive), as in v7b 13:44; unloaded by hand. Chain fix: unload the control explicitly after the smoke |
| 12-09 16:33 | C4 | **stopped before any session:** s15 found `-best` spilled (size 40.1 GB, VRAM 25.8 GB) and left Qwen4 out. Read: on an empty box `-best` spills on 3 of 3 loads (16:35–16:37); `-mtp0` fits (25.3/25.3 GB). At 14:36 `-best` fitted (27.2 GB). Free VRAM on the box has dropped since then (cause unknown, no SSH; fits the slow box at 14:29). s15 files moved to `results/v7c-aborted-1633/` |
| 12-09 16:37 | C4 | **deviation, before any arm data:** Qwen4 runs as `-mtp0` (fits; B7 quality ≥ `-best`; only prefill −13%). **The `claude-ol-qwen4` alias (`-best`) spills now too: owner to decide** |
| 12-09 16:37 | C4 | **stopped: the box's Ollama is broken.** Every load fails: `llama-server binary not found` (/usr/local/lib/ollama/...). `/api/version` still says 0.40.21 and 45 tags are listed, so the files under the running server changed: someone works on the box (an install or upgrade). No session ran; nothing is booked. Files moved to `results/v7c-aborted-1633/`. This may also explain the VRAM drop and the slow box at 14:29. Waiting for the owner |
| 12-09 16:45 | C4 | box works again (owner: "retry now"): Ollama 0.40.21, `-mtp0` 100% GPU (25.3/25.3 GB); `-best` still spills (25.8/40.1 GB). Arm restarted 16:46 with `-mtp0` |
| 12-09 16:49 | C4 | **stopped by the owner** (box needed for coding). Done before the stop: residency (all three 100% GPU), T5 x8 in-arm: Qwen4 `-mtp0` 5/8, control 8/8; KAT T5 killed mid-run. No session ran. s15 keeps the valid T5 rows on resume |
| 12-09 16:56 | — | **the `-best` "spill" is not a slowdown (own misreading, corrected):** quick bench, 1 rep each, empty box: `-mtp0` (25.3/25.3 GB) prefill 3031 tok/s, gen 101.9; `-best` (25.8/40.1 GB) prefill 3474 (+15%), gen 102.3. The 14.3 GB outside VRAM is Qwen4's n-gram table in host RAM (v7: no speed cost). Since the box reinstall (~16:37) Ollama counts it in `size`; at 14:36 it did not (27.2 GB). The s15 residency check (size == size_vram) and ollamaFarm's "SPLIT→CPU 5.3x" flag both misread it. The alias stays on `-best`. The arm keeps `-mtp0` so that s15 accepts Qwen4 (quality the same; prefill −13–15%) |
| 12-09 17:05 | — | Ollama on .67 checked: still 0.40.21 (latest stable; 0.40.22 is rc1 only). .37 runs 0.40.14. The 16:37 failure was a reinstall or repair of the same version |
| 12-09 17:07 | — | repeat speed runs (3 per tag) stopped before the first result: the owner uses the box with `claude-ol-qwen4` (`-best`). Speed stays n=1: `-best` prefill +15%, gen equal |
| 12-10 09:0x | step 0 | speed repeat done, empty box, alternating n=3: mtp0 prefill median 3150 tok/s, gen 100.3; best prefill 3459 (+9.8%), gen 99.1 (−1.2%). Rule B6-3 needs +10% prefill for `-best` to stay the alias: 9.8% < 10% → per the rule `-mtp0` becomes the alias. The alias lives on the box (no SSH from here): owner switches it or keeps `-best`; rows in results/speed-alias-rs1209.tsv |
| 12-10 09:1x | C4 | chain started: arm rs1209 = Qwen4 `-mtp0`, control, KAT × rsexpr rspool rsini × n=3, thinking on; s15 resumes and skips valid rows |
| 12-10 09:18–09:22 | C4 | **stopped, no session ran:** s15 booked all three models as "did not load". Read: each reply has `"done":true` and a load time (14–117 s), so each model loaded and answered. Then `/api/ps` showed `-best`, not our model. Another client (the owner's `claude-ol-qwen4`) evicted it. Harness defect, not a model result |
| 12-10 09:32–09:36 | C4 | same at the restart (pass 1). `-best` stayed resident and its `expires_at` moved forward: the box is in use. Chain stopped by hand 09:36. Nothing booked |
| 12-10 09:38 | harness | `s15-refresh.sh` residency: a `"done":true` reply with the model absent from `/api/ps` now **stops** the job ("evicted: box in use"). It never books "did not load" for it |
| 12-10 09:45 | report | `report.html` has a v7c section, generated from `speed-alias-rs1209.tsv`, `cc-session-rs1209.tsv` and the "Resume here" state. No arm data yet |
| 12-10 09:55 | report | owner: "make it crisp, which model to deploy". The top of `report.html` is now a deploy view: three cards (default, correctness, do not deploy) and a "where each model wins" matrix with tooltips. Self-review: 12 findings, all fixed (`review_20261210.md`). Open: the overlap rule (finding 7) |
| 12-10 15:59 | C4 | owner: "the box is available, do the Rust benchmarks". Box checked: 0.40.21, only the owner's `-best` resident (keep-alive ran out 16:00). `c7-chain.sh` started; Qwen4 as `-mtp0` (rule B6-3). 16:00: all three models 100% GPU; T5 in-arm: Qwen4 `-mtp0` 5/8, control 8/8, KAT 8/8 |
| 12-10 16:24 | C4 | **stopped by the chain's own guard: less than 5 GB free in /home** (4.0 GB; other projects on the laptop write too, e.g. Rust_and_Robbery builds). Nothing wrong is booked; 2 Qwen4 sessions done (rsexpr 21%, rspool 100%; not read yet), s15 resumes them. Side result, step C: prefix cache works for Qwen4: 151k-token prompt, repeat prefill 0.1 s, extend 0.5 s (cold 2845 tok/s). Waits for disk space (owner) |
| 12-10 17:29 | C4 | 196 GB free (owner freed space; `uv cache prune`, qtscrobbler and qs-tools caches removed on the owner's order). Chain restarted; s15 kept T5, step C and the 2 sessions |
| 12-10 17:32 | C5 | read Qwen4 rsexpr r1 (3/14, timeout): **real result, not the harness.** Model 100% GPU for the whole session (ps log). 4 tool calls; then ~140k characters of thinking in two blocks, with the full parser written inside the thinking, never as an edit. The 600 s limit stopped it; patch empty (285 B), so 3/14 = the untouched crate |
| 12-10 18:08 | C4 | **stopped by the owner (laptop hibernates).** All chain processes killed, box unloaded (`/api/ps` empty). Booked: 10 sessions (round 1 complete for all three, Qwen3.6 rsexpr r2). The Qwen3.6 rspool r2 session was killed mid-run: check its row on resume and void it if booked. Restart with the command below; s15 skips valid rows |
| 12-10 21:00 | C4 | **box unreachable**: the laptop is on WiFi (192.168.0.x) only; the box needs the USB ethernet link. Ping 0/2, Ollama no answer. Not started. The killed Qwen3.6 rspool r2 has no row (nothing to void) |
| 12-10 21:02 | C5 (partial) | all 10 booked rows read. Three timeouts (Qwen4 rsexpr r1, Qwen4 rsini r1, Qwen3.6 rsini r1) are real: one 140–190k-char thinking block, no edit, empty patch. Re-scoring every patch on the laptop gives the booked score each time (harness consistent). Misses are the designed traps: rsexpr unary minus vs `^`, `i64::MIN`, checked overflow, char positions; rspool deadlocks on a full queue (h07, h12 time out) and drop with queued jobs; rsini borrowed quoted values, escapes, continuation, CRLF. Qwen4 rspool 14/14 |
| 12-11 14:05 | C4 | owner: "continue the Rust benchmark, get all done". Box reachable again (USB ethernet), 0.40.21, `/api/ps` empty |
| 12-11 14:07 | harness | the pinned client was gone: `~/.local/share/claude/versions/2.1.337` was removed by the auto-update cleanup (symlink dangling). Restored from npm into `~/bench-pin-claude-npm`; symlink points there now; `--version` = 2.1.337 |
| 12-11 14:08 | news | owner: check for new Claude Code guides; give simple tasks to `claude-ol-qwen4` (dogfooding, save Anthropic tokens). Qwen4 subagent did the web check in 2 min (box idle, before C4). Findings below ("News check 12-11"). Then `-best` unloaded |
| 12-11 15:09 | C4 | stopped by the 5 GB disk guard (4 GB free). 18 of 27 booked (round 2 complete) |
| 12-11 16:03 | disk | owner allowed: `uv cache prune`, `~/.cache/qs-maint-dec11.*` (11 GB), `~/.cache/pip`, `~/.cache/puppeteer`; owner asked for a cleanup of finished work: `target/` removed in 14 merged, clean, unused `RR_wt_*` worktrees. 130 GB free |
| 12-11 16:03 | C4 | chain restarted for round 3 (9 sessions) |
| 12-11 17:02 | C4 | **arm complete: 27 of 27 sessions.** The chain stopped with "s15 left a model out": a false alarm. Its grep read the whole log and matched the stopped 12-10 09:19 pass. The last pass has 0 matches. Fixed (b67f84b). Dashboard crashed on missing (i) tips for the Rust columns; fixed (cf2c152). Done marker set, results copied to `~/bench-backup-v7b/` |
| 12-11 17:05–17:51 | C5 | the `claude-ol-qwen4` subagent re-scored and read the 18 rows of runs 2–3 (box free, chain ended). All 18 re-scores match the booked score. Every session 100% GPU for its whole time, no other model seen. Every timeout: 0 edits, one 90k–157k-char thinking block, no result event = model result. Qwen4 rspool r2: one correct Write, then the 600 s limit; 14/14 counts (rule 2). One subagent re-score was wrong at first (rsexpr r3 4/14 on an empty patch); my own re-score of the untouched crate gave 3/14 three times; the subagent then corrected it. The subagent wrote no report in 48 min and was stopped; its data file was complete |
| 12-11 17:55 | C5 | verdict written (above). KAT best on rsexpr and rsini, Qwen4 best on rspool |
| 12-11 14:10 | C4 | chain restarted with 2.1.337. Qwen4 `-mtp0` resident 25 GB, 100% GPU. Disk: 8.4 GB free in /home (guard stops at 5 GB; other projects write too) |

## News check 12-11 (done by the `claude-ol-qwen4` subagent; changelog items re-checked against the source)

1. Claude Code 2.1.340/341: `lockedEffortLevel` setting; a mistyped `maxEffortLevel` was ignored silently before. Use it to pin effort for a subagent.
2. 2.1.340: numeric env vars keep their unit now (`64k` = 64000). Our harness sets plain numbers (`290000`), so it is not affected.
3. 2.1.345: a resumed session behind `ANTHROPIC_BASE_URL` no longer switches to another model ID. Subagent status lines use fewer tokens behind a proxy.
4. 2.1.345: hooks get `model` and `context_window.context_window_size`. A Stop hook can log context use per turn.
5. Ollama 0.40.22 (12-05, not re-checked: GitHub API rate limit): the renderer advertises Qwen4's reasoning effort levels. This supports the "thinking length" candidate test. It is an "after the round" item: no server change during C4.
6. Reddit search was blocked (403/404). HN had no new authoritative guide, only small tools (token, context and subagent watchers); none tested.

## Resume here

State (12-11 21:05): **round v7c is complete and pushed.** Arm rs1209: 27 of 27 sessions, C5 done, verdict above, review `review_20261211.md` (7 fixed, 1 open for the owner). No job runs. The box is empty, but the laptop cannot reach it now (no USB ethernet after hibernate).

Result in one line: **KAT is the model for Rust** (71.4); Qwen4 is second (52.2, best only on rspool, 6 of 9 sessions time out at 600 s); Qwen3.6 is third (46.7).

Fixed settings for the next arm:
- Client: the newest. Pin `~/bench-pin-claude-2.1.345` (a copy outside the auto-update path). Before a new arm, check `claude --version` against the newest release; copy a newer one to `~/bench-pin-claude-<ver>` and set `BENCH_CLIENT=<ver>`.
- A new client or a new limit makes a new arm. It re-runs all its models and is never pooled with rs1209.
- Disk: check `df -h /home` before the start (the chain stops below 5 GB; other projects fill /home fast).

Open decisions for the owner (nothing starts without one):
1. **A/B arm `rs1209-t1200`**: the session limit 1200 s instead of 600 s, Qwen4 `-mtp0` plus KAT (same limit for both), tasks rsexpr and rsini, n=3. About 12 sessions, ~3 h box time. Question: does Qwen4 finish the code when it has time?
2. **Ollama 0.40.22 upgrade** (shared server) and a Qwen4 effort-level test (`low`/`medium` vs default) on shell, Qt/QML and the Rust tasks (~1–2 h). This is the only real speed lever for Qwen4.
3. Overlap rule (review_20261210 finding 7): do overlapping run ranges count as a tie? Fix it before new data.
4. T5 rule for thinking models: book T5 with thinking on, or add `read_file` to T5.
5. Optional: cache check for one continuous agent (TTFT per turn, preset 90k context, ~20 min).

Known and not fixed: ollamaFarm (not in this repo) still reads Qwen4's host-RAM n-gram table as a spill. s15 accepts it now (`hostram-ok.tsv`).

Checks before any box run:
1. Plug in the USB ethernet. `ping -c2 192.168.100.67`.
2. Ask the owner that the box is free.
3. `curl --noproxy '*' -fsS http://192.168.100.67:11434/api/version` (0.40.21 unless the owner upgraded) and `/api/ps` empty.
4. `df -h /home` shows more than 20 GB free.

Start the A/B arm (after decision 1). s15 takes `SESSION_TIMEOUT` from the environment (default 600, since 12-11):
```
cd ollamaClaudeCode_v4_tielCoder
PATH=$HOME/bench-pin-claude-2.1.345:$PATH SESSION_TIMEOUT=1200 ARM=rs1209-t1200 RUNS=3 SKIP_PREPARE=1 \
  MODELS_OVERRIDE="qwen4:35b-a3b-q4km-ctx327k-mtp0 kat-coder-v2.5:q5km-ctx256k-agentic" S15_TASKS="rsexpr rsini" \
  setsid nohup systemd-inhibit --what=sleep:idle --why=v7c-t1200 ./s15-refresh.sh >/dev/null 2>&1 &
```
Watch: `tail -f results/s15-rs1209-t1200.log`. s15 stops at its 108 min budget ("STOPPED: time budget"); start the same command again, it skips valid rows. To stop: kill `s15-refresh.sh`, `cc-session.sh`, `gate-rerun.py`, `summary-probe.py` and any `claude -p` child; then unload the box (`keep_alive 0`).
