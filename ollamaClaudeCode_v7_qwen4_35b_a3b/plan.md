# Round v7c: Rust tasks (plan, 2026-12-09)

Living document of this round. It holds the verdict so far, the plan with times, the rule, the status and a
"Resume here" section. Base: round v7b (`ROUND_2026-12-07b.md`), same box, same tags, same harness.

## Verdict so far

None yet. The plan and the rule were committed before any task or data exists.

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
| C0 | plan and rule (this file), committed before any task exists | 15 min | open |
| C1 | write the three tasks (crate, visible tests, hidden checks, reference solution, prompt) | 1.5 h (laptop) | open |
| C2 | calibration test (`test_fixtures_v7c.py`): reference green and 14/14; untouched red and ≤ 40% | 15 min | open |
| C3 | smoke: one session of the control on one task, to prove the harness path (not booked) | 10 min (box) | open |
| C4 | arm **rs1209**: Qwen4 `-best`, control, KAT; three tasks; n=3; thinking on; s15 round-robin | ~1.5 h (box) | open |
| C5 | read every FAIL and every low score (suspect the harness first); report section; verdict; review | 45 min | open |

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

## Resume here

State: C0. Nothing runs.
