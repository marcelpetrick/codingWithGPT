# v7: Qwen4-35B-A3B on the Ollama box

This file is the living document of the task. It holds the verdict, the plan, the status and the
"Resume here" section. The report (`report.html`) is generated from the result files.

## Quick overview

This project measures if Qwen4-35B-A3B is a good local model for Claude Code on a 40 GB Ollama server.
It compares Qwen4 with Qwen3.6 (the control) and KAT-Coder-V2.5 (the default). There are three rounds:

| round | question | answer | document |
|---|---|---|---|
| v7, 12-07 | is Qwen4 better than Qwen3.6? | more correct, but slower. It fails the tool-call gate T5 | this file |
| v7b, 12-09 | new tasks and better parameters | best on LVGL, shell and Qt/QML. **Use `claude-ol-qwen4` when correctness matters more than time** (owner decision) | [`ROUND_2026-12-07b.md`](ROUND_2026-12-07b.md) |
| v7c, 12-11 | Rust | **KAT is the model for Rust.** Qwen4 is better only on the thread pool task | [`plan.md`](plan.md) |

KAT stays the default alias. The verdict below is from round v7 only. Round v7b replaces its advice about the alias.

To regenerate the report from the saved results, run `python3 make_report.py` and open [`report.html`](report.html).
To check the code, run `python3 -m pytest -q`. To measure again, use the commands in "Resume here".

**Limits:** The scripts need `../ollamaClaudeCode_v4_tielCoder` (the harness), the `claude` CLI and an idle server with
Ollama 0.40.21 or newer. The server address is fixed as the default. The step markers `results/done-*` are not in git,
so a fresh clone starts the chain from step 1 and pulls the 37 GB model.

## Verdict (2026-12-07 13:08, arm q4w1207, n=3, Ollama 0.40.21, Claude Code 2.1.337)

**Do not use Qwen4-35B-A3B as an alias now. Keep KAT as the default.** Qwen4 fails the tool-call gate: T5 is 6/8, and the rule needs 7/8. Both misses were read: it asks for the file content in text instead of calling the tool. In the lost arm it was 7/8, so it is 13/16 over both arms; the control and KAT are 16/16.

**Owner's question, Qwen4 vs Qwen3.6:**
- **Better: yes.** Correctness 98.4 against 81.2 (+17.2 points; "better" needs more than 3). Qwen4 had full marks in all 9 sessions. The biggest gain is Qt/C++: 100% against 50%.
- **Faster: no, the control is faster.** Session totals per run: Qwen4 671–867 s, control 158–474 s. Generation speed: Qwen4 63–77 tok/s, control 112–131 tok/s. Qwen4 thinks much longer (20k–110k thinking chars per session).
- KAT (default alias) scores 89.8 at 141–161 s per run. Qwen4 is 8.6 points above KAT, but 5× slower and not ranked.

| model | correctness | Python | Qt/C++ | GitLab | summary | T5 | session totals per run |
|---|---|---|---|---|---|---|---|
| Qwen4-35B-A3B @327680 | **98.4** | 100% | 100% | 100% | 94% | **6/8** | 671–867 s |
| KAT-Coder-V2.5 (default) | 89.8 | 94% | 71% | 93% | 100% | 8/8 | 141–161 s |
| Qwen3.6-35B-A3B (control) | 81.2 | 94% | 50% | 87% | 94% | 8/8 | 158–474 s |

**Profile:** the largest window at 100% GPU is 327680 (25.2 GB on the GPU; the ~11 GB n-gram table stays in host RAM). A needle at 306258 tokens (93%) passes. Past the window, Ollama answers HTTP 400; it does not cut silently. The control's speed did not drop during the benchmark (rule 5).

**Cross-check:** the lost arm q4w1204 (`results/lost-q4w1204/`, not booked) gave the same order: Qwen4 100.0, control 89.8 (n=2), KAT 88.4, Qwen4 ~5× slower.

**What would change the verdict:** a Qwen4 that calls the tool at T5 ≥ 7/8 (a newer Ollama parser or chat template, or a thinking-off arm), checked in a new arm. See "After the round".

## The task

The owner wants to test [`Qwen/Qwen4-35B-A3B`](https://huggingface.co/Qwen/Qwen4-35B-A3B) on the
40 GB box `192.168.100.67`, profile it and benchmark it the usual way (round 11-02 harness), and
compare it with Qwen3.6-35B-A3B and with the published benchmark values. Output: `report.html`.

## What the model is (pre-evaluation, 2026-12-04)

| item | fact | source |
|---|---|---|
| size | 35B total, 3B active, plus a 20B n-gram embedding and a 2B MTP layer. 56.8B parameters in the safetensors | card, HF API |
| layers | 40: 30 Gated DeltaNet + 10 sparse attention (2 KV heads, head dim 256). MoE 256 experts, 8 + 1 shared active | `config.json` |
| type | vision-language (`Qwen4MoeForConditionalGeneration`); GGUF arch `qwen4exp` | config, GGUF pages |
| context | 1,048,576 native | card |
| thinking | on by default, effort `high`; levels `xhigh`, `high`, `low`, `off` | card |
| sampler (thinking) | temperature 1.0, top_p 0.95, top_k 20, min_p 0, presence_penalty 0 | card |
| license | Apache-2.0; repo created 2026-12-03 | HF API |
| Ollama | `qwen4:35b-a3b-q4_K_M`, 37 GB, tools + thinking + vision. **Needs Ollama 0.40.21** (released 2026-12-04, llama.cpp b12973). The box runs 0.40.11 | ollama.com, GitHub release notes |
| other GGUF | unsloth UD-Q4_K_M 35.2 GB; bartowski Q4_K_M 37.3 GB, Q4_K_S 35.8 GB | HF |
| community | 53 threads; mixed-language output in Japanese/Chinese (#45), `trust_remote_code` (#50). No llama.cpp or Ollama bug thread. Reddit RSS answered HTTP 429 | HF discussions |

### Published benchmark values (claims, not our measurements; web check 2026-12-07)

**Verdict of the web check:** Qwen4 and Qwen3.6 share few vendor numbers, because the Qwen4 card compares Qwen4 with Qwen3.8 models and Inkling2 Mini, not with Qwen3.6. Artificial Analysis (AA) measured both models with one method, so those rows compare directly. On them Qwen4 is ahead on every shared benchmark. The full table (34 rows, with sources) is in `published.json` and in the report.

| benchmark | Qwen4-35B-A3B | Qwen3.6-35B-A3B | source |
|---|---|---|---|
| AA HLE-Diamond | 11.1% | 6.9% | AA, both |
| AA MMMU-Pro | 76% | 75% | AA, both |
| AA AutomationBench-AA | 57.9% | 5.2% | AA, both |
| AA-Briefcase v1.1 (Elo) | 1485 | 717 | AA, both |
| AA GDP.pdf | 15.6% | 6.6% | AA, both |
| AA Terminal-Bench 4.1 | 21.2% | 0.0% | AA, both; the 0.0% looks like a failed run |
| AA Intelligence Index v5.0.2 | 25 | no score | AA |
| NL2Repo | 51.7 | 29.4 | both vendor cards |
| GPQA (Diamond) | 86.9 | 86.0 | both vendor cards (AA: 84.1 for Qwen3.6) |
| DeepSWE v1.1 | 61.8 | not published | Qwen4 card |
| SWE-bench Verified / Pro | not published | 73.4 / 49.5 | Qwen3.6 card |
| LiveCodeBench v6 | not published | 80.4 | Qwen3.6 card |
| AA output speed | 231 tok/s (Alibaba API) | 104 tok/s | AA; providers may differ |

There is still no like-for-like SWE-bench or LiveCodeBench number for Qwen4. That is the reason to measure here.
The Qwen4 card table is the image `score.png` (12 charts). It was read by hand on 12-07.

Sources: [Qwen4 card](https://huggingface.co/Qwen/Qwen4-35B-A3B), [Qwen3.6 card](https://huggingface.co/Qwen/Qwen3.6-35B-A3B),
[AA Qwen4](https://artificialanalysis.ai/models/qwen4-35b-a3b), [AA Qwen3.6](https://artificialanalysis.ai/models/qwen3-6-35b-a3b),
[Kingy, Qwen4 vs Qwen3.6](https://kingy.ai/blog/qwen4-35b-a3b-vs-qwen3-6-35b-a3b/), [Flavio Copes](https://flaviocopes.com/qwen4-35b-a3b/),
[OpenRouter compare](https://openrouter.ai/compare/qwen/qwen3.6-35b-a3b/qwen/qwen4-35b-a3b).

## The VRAM and window question (fixed before the data)

**Why the benchmark uses 200k and the profile goes up to 1M.** 200k is the window of round v6, so
the three models stay comparable, and the longest task (summary) needs only ~150k. It is not a limit
of Qwen4. Only 10 of its 40 layers keep a KV cache (2 KV heads, head dim 256). That is about
20 KB per token at f16: 200k ≈ 4 GB, 524k ≈ 10.7 GB, 1M ≈ 21 GB. So a larger window may fit if the
weights leave room. P3 finds the largest window at 100% GPU, and a needle test checks that the model
can really read it. **Owner, 12-04 13:10: "more context is better". The benchmark uses the largest
fitting window too** (it replaces the 200k of the first plan). The other two models keep their tags.

The weights (37 GB) are larger than the usable VRAM (~35.5 GB, `AGENTS.md`). The 20B n-gram
embedding is a lookup table. llama.cpp keeps token-embedding lookups in host RAM, so the GPU part
may be only ~23 GB. Nobody has published this for Ollama. P3 measures it with `/api/ps`.

## Plan

| step | what | est. | status |
|---|---|---|---|
| P0 | pre-evaluate, write the plan, red team, fix the rule | 30 min | done 12:55 |
| P1 | **owner:** upgrade `.67` from 0.40.11 to 0.40.21 (the only version that loads `qwen4exp`) | 10 min | done 12-04 13:06 (colleague) |
| P2 | pull `qwen4:35b-a3b-q4_K_M` (37 GB) | 20 min | done 12-04 15:31 |
| P3 | window ladder: bake and load 1048576, 786432, 524288, 393216, 262144, 200000, 160000, 131072; the first at 100% GPU with the full `context_length`, then bisection toward the failing rung above in 32768-token steps, gives MAX. Then profile: smoke (tool call, thinking chars, gen tok/s), `tokrate.sh` (Qwen4 and qwen3.6 on the new version), overflow past MAX, needle at ~90% of MAX | 40 min | done 12-07 10:10 (MAX 327680); the 90% needle is to repeat (finding 6) |
| P4 | measure: s15 harness, arm `q4w1207` (q4w1204 lost), n=3, tag at MAX: Qwen4, qwen3.6 control, KAT champion. Same client, same server state | ~2 h, detached | done 12-07 13:03 (arm q4w1207) |
| — | P2–P4 and the report run as one chain: `v7-chain.sh`. It waits for the upgrade by itself | — | ready, tested |
| P5 | read every failure and void run in the transcripts; then believe the score | 30 min | done 12-07 13:05: leak scan 0/27, all failures read |
| P6 | `make_report.py` → `report.html` (sortable, (i) per column and per model, published values section); verdict; review file; commit | 45 min | done 12-07 13:15 |

Thinking stays as shipped (Claude Code sends effort `high`; all three models get it). Thinking
characters are recorded per run. A thinking-off arm is a later item, only if P4 shows long sessions.

## The rule (fixed before the data)

The round 11-02 rule applies unchanged (`../ollamaClaudeCode_v4_tielCoder/ROUND_2026-11-02.md`, "The rule"):
correctness = mean over four tasks of the median share of checks; T5 ≥ 7/8 or not ranked; n=3 final;
a session stops at 600 s and keeps the score of its final state.

1. **Residency:** the tag must be 100% on the GPU (`size_vram == size`) at `num_ctx`. Else step down
   200000 → 160000 → 131072. At 131072 the summary task (~150k tokens) is reported "does not fit" and scores 0.
   If no step fits, stop: no quant below Q4_K_M (owner's floor).
2. **vs Qwen3.6 (the owner's question):** "better" if correctness is more than 3 points higher; "same" within 3 points.
   "Faster": per run, add the wall times of the three session tasks. Qwen4 is faster if its median total is ≤ 75%
   of Qwen3.6's and its largest total is below Qwen3.6's smallest (`v7lib.faster`).
4. **Window:** a rung counts only if `size_vram == size` and `/api/ps` `context_length` equals the asked `num_ctx`.
   A silent cap is not a fit. MAX is the largest fit, to 32768 tokens (`v7lib.probe`).
5. **Shared GPU (12-04 13:20, changed 12-07 10:05):** another program (a webcam job) uses GPU time and VRAM on `.67`.
   Owner, 12-07: it uses 1.2 GB of VRAM and at most 6% GPU load, and it was already present during the ladder.
   So the 2 GB headroom is removed (`HEADROOM = 0`): **the benchmark window is MAX** (`v7lib.bench_ctx`).
   The slope uses resident rows only. The control's speed is measured before and after the
   benchmark; a drop of more than 10% marks the speed numbers "GPU shared". Correctness is not affected.
3. **Default alias:** T5 ≥ 7/8 and correctness more than 3 points above KAT. **Extra alias:** within 3 points of KAT. Else not used.

## Red team of the plan

| # | attack | consequence if true | counter-measure |
|---|---|---|---|
| 1 | the 0.40.21 upgrade changes the speed of the other models (0.32.15 moved them 0% to +221%) | Qwen4 compared with stale numbers | qwen3.6 and KAT run again in arm `q4w1204`; no cross-arm comparison |
| 2 | the client moved too: 2.1.327 (v6) → 2.1.336 now | a client effect read as a model effect | same arm, same client for all three; the version is in every row |
| 3 | 37 GB does not fit; a partial spill looks like a slow model | 5× slower, wrong verdict | P3 residency check stops the run; void rule |
| 4 | the n-gram embedding sits in host RAM and is slow per token | lower tok/s that is real | reported as the real speed; it is how the box runs it |
| 5 | thinking at `high` makes sessions long (AA: 175M tokens for its index) | 600 s timeouts | the rule counts it; transcripts say why; thinking-off arm as follow-up |
| 6 | the Ollama renderer or parser for `qwen4exp` is new and wrong for tool calls | false T5 fail | read raw tool calls (P5); compare with the card's chat template |
| 7 | past `num_ctx` the context is silently halved (7 of 10 models) | confident wrong work | overflow probe in P3; the alias caps Claude Code below `num_ctx` |
| 8 | the box is in use by its colleague owner | foreign model, void runs | `idle.sh` waits, never evicts |
| 9 | the model is one day old; vendor numbers are an image | false confidence | n=3; published values are labelled claims |
| 10 | the box disk is full (v6: HTTP 500 at 28.6 GB) | pull fails | the pull error stops the job |
| 11 | Ollama loads a smaller window than asked and reports success | a false "fits at 1M" | the ladder compares `context_length` with `num_ctx`; tested (`test_chain.py`) |
| 12 | s15 stage A pulls its old NEW list (MiniCPM, Distill: deleted 11-18) | ~50 GB unwanted pulls | `SKIP_PREPARE=1` (commit a75fb34) |
| 13 | `idle.sh` sees `qwen4:` as foreign and waits out our own model | the chain stops as "busy" | `qwen4:` added to OURS (commit a75fb34) |
| 14 | the webcam job takes more VRAM after the ladder | Qwen4 spills mid-run; s15 leaves it out and still says DONE | 2 GB headroom; the chain stops if s15 left Qwen4 out (pattern tested against every s15 message) |
| 15 | the webcam job takes GPU time | lower tok/s for all models | same arm, interleaved; control speed before and after; label the speed numbers |
| 16 | Ollama cancels a pull when its client disconnects | a restart looks like a stuck pull | measured: the pull resumes (2.42 → 4.92 GB after the restart) |

## Status

| time | step | result |
|---|---|---|
| 12-04 12:30 | P0 | box `.67` idle, Ollama 0.40.11; client 2.1.336. Server found in `../ollamaClaudeCode_v4_tielCoder/ollama_systems.md` |
| 12-04 12:40 | P0 | card read; Ollama tag exists, needs 0.40.21 |
| 12-04 12:55 | P0 | plan, rule and red team written |
| 12-04 13:00 | P1 | owner: we do not upgrade `.67`. The colleague who runs `.67` has access and was asked to upgrade it. Round waits. Nothing ran on the box |
| 12-04 13:45 | P2–P6 | `v7-chain.sh`, `v7lib.py`, `v7profile.py`, `make_report.py` written; 20 tests green, 98% coverage. The chain test caught a harness defect: a JSON match that only fits compact JSON. The owner asked why only 200k: the window ladder up to 1M was added to P3 |
| 12-04 13:06 | P1 | the chain saw Ollama 0.40.21 on `.67` |
| 12-04 13:11 | check | quick check (owner): box idle; registry tag 36.08 GB weights + 0.9 GB vision projector; control qwen3.6 loads 32.74 GB at 262144, 100% GPU, 129–135 tok/s (v1: 131.5). The first reply ran at 0.1 tok/s: a one-time warm-up after the restart, gone on the second |
| 12-04 13:12 | P3 | chain stopped by hand: the owner wants the benchmark at the largest fitting window. Bisection added; 23 tests green. The chain test caught a defect in this edit (a text match cut half the script); restored from git |
| 12-04 13:14 | P2 | chain restarted; pull at ~24 MB/s (36.08 GB) |
| 12-04 13:17 | P3 | chain stopped by hand again: the colleague reported a webcam job that shares the GPU and VRAM on `.67`. Added rule 5 (2 GB headroom), the s15 left-out guard and the control speed after the benchmark. 31 tests green |
| 12-04 13:18 | P2 | chain restarted; the pull resumed at 2.4 GB; end expected ~13:41 |
| 12-04 15:05 | P2 | pull try 1 failed at 15:05 (`max retries exceeded: unexpected EOF`); try 2 succeeded at 15:31 |
| 12-04 15:34 | P3 | ladder and bisection done. Largest window at 100% GPU: **327680**. 360448 spills. 1M, 786k, 524k and 393k spill. Data: `results/ladder.tsv` |
| 12-04 15:34 | P3 | the chain picked benchmark window 131072. **Harness defect:** the headroom slope came from spilled rows (see open findings) |
| 12-04 15:35 | P4 | smoke at 131072: tool call OK, 28 tok/s, no thinking text. Chain stopped by hand. A leftover smoke at 327680 then gave 71 tok/s, 28 thinking chars |
| 12-04 15:45 | — | owner: paused until next week. Box left idle (`/api/ps` empty) |
| 12-07 09:55 | resume | box idle, Ollama 0.40.21, chain not running, 32 tests green |
| 12-07 10:00 | check | control qwen3.6 loads 32.74 GB at 262144, KAT 32.51 GB at 262144: both 100% GPU. Control speed 128–134 tok/s (400 tokens, two runs), same as 12-04. A 64-token reply gave 47 tok/s: too short to measure |
| 12-07 10:05 | rule 5 | owner: the webcam job uses 1.2 GB VRAM and ≤ 6% GPU. Headroom removed; benchmark window = MAX = 327680. Slope fixed to resident rows |
| 12-07 10:03 | P3–P4 | chain restarted (client 2.1.337; 12-04 was 2.1.336, all three models use the same client). Steps 1–3 skipped |
| 12-07 10:05 | P3 | smoke at 327680: tool call OK, 100% GPU (25.2 GB), 77.5 tok/s, 0 thinking chars |
| 12-07 10:06 | P3 | `tokrate.sh` gen tok/s at 0 / 2k / 20k words: Qwen4 76.5 / 74.0 / 63.6, control 129.1 / 131.1 / 112.3. Prefill: Qwen4 2047 / 1487, control 3742 / 5881. Qwen4 is about half the control's speed |
| 12-07 10:07 | P3 | overflow past 327680: HTTP 400 (`prompt is longer than the context length`). No silent cut |
| 12-07 10:09 | P3 | needle: PASS at 146968 and 181080 tokens. The 90% needle sent ~361k tokens and got HTTP 400: **harness defect** (finding 6) |
| 12-07 10:10 | P4 | s15 pass 1 started (Qwen4 at 327680, control, KAT; n=3) |
| 12-07 10:12 | P4 | T5 x8: Qwen4 **7/8** (ranked, flaky), control 8/8, KAT 8/8. The Qwen4 miss (run 6) is real: it asked for the file content in text and made no tool call (`end_turn`). Not a harness defect |
| 12-07 10:12–10:20 | P4 | stage C summary probe, Qwen4 at 151432 tokens: cold 14/16 (prefill 82.5 s, wall 127 s), repeat 16/16 (prefill 0.1 s, wall 25 s), extend 16/16 (wall 23 s). The prompt cache works |
| 12-07 10:12–10:20 | P4 | stage C summary probe, control at 151419 tokens: cold 15/16 (prefill 42.2 s, wall 107 s), repeat 15/16 (wall 50 s), extend 15/16 (wall 42 s). Qwen4 prefills at half the control's speed but writes shorter summaries |
| 12-07 10:12–10:20 | P4 | stage C summary probe, KAT at 151419 tokens: cold 14/16 (prefill 45.9 s, wall 74 s), repeat 16/16 (wall 19 s), extend 15/16 (wall 19 s). Stage D (sessions, 3 rounds, round-robin) started 10:20 |
| 12-07 10:29 | P4 | round 1, Qwen4 Python (`hard`): **18/18 PASS**, 521 s wall (limit 600 s), 15 tool calls, 110381 thinking chars, longest gap 218 s. Thinking works in Claude Code sessions |
| 12-07 10:35 | docs | web check of the published values (34 rows, sources); report: SI number prefixes, "no data yet" in empty chart groups, wrapped tables |
| 12-07 10:40 | fix | needle sizing fixed (finding 6) and step 6b added; the chain file was replaced by rename, the running chain keeps its copy. Follow-up restart armed |
| 12-07 10:45 | P4 | **round 1 done.** Python / Qt/C++ / GitLab, score and wall time: Qwen4 18/18 521 s, 14/14 477 s, 15/15 80 s; control 18/18 49 s, 9/14 77 s, 14/15 21 s; KAT 18/18 45 s, 11/14 91 s, 13/15 31 s. Qwen4 has full marks but ~8× the session time (110k / 92k thinking chars on Python / Qt/C++). n=1: not a result yet |
| 12-07 11:02 | P4 | **round 2 done:** control 17/18 46 s, 11/14 93 s, 15/15 26 s; KAT 17/18 40 s, 12/14 76 s, 14/15 25 s; Qwen4 Python 18/18 141 s, **Qt/C++ FAIL 2/14 at 500 s** (finding 7), GitLab 15/15 98 s |
| 12-07 11:22 | P4 | round 3: KAT 17/18 39 s, 6/14 145 s, 13/15 28 s; Qwen4 18/18 164 s, **Qt/C++ 14/14 at the 600 s limit** (timeout; the rule keeps the final-state score, `refresh-compare.py` checked), 15/15 46 s. Control round 3 runs |
| 12-07 11:15 | P5 | `p5_leakscan.py` over rounds 1–2: 1 of 19 transcripts has a tool call inside the thinking (the Qwen4 Qt/C++ 2/14 run). Control and KAT: none |
| 12-07 11:24 | P4 | control round 3 Python: void twice (no result event; the retry wrote an empty transcript and an empty `/api/ps` log). s15 left the control out and ended DONE with the control at n=2. **Cause: /home full** (finding 8), not the model |
| 12-07 11:24 | P3 | control speed after the benchmark: 127.5 / 128.4 tok/s (before 129.1 / 131.1). No drop: the speed numbers stand (rule 5) |
| 12-07 11:28 | P3 | step 6b needle at 160545 words: **PASS at 306258 tokens (93% of the window)**. The step stopped only because `tee` could not write its log (disk full) |
| 12-07 11:30 | fix | owner: `cargo clean` in another project freed 22 GB; /home 40 GB free |
| 12-07 11:31 | P4 | `results/rerun-control-r3.sh`: s15 for the control only (skips valid runs), then the chain (needle again, report) |
| 12-07 11:35 | stop | the rerun s15 started round 1 again: `cc-session-q4w1204.tsv` held only its header. Stopped by hand at 11:35 (it had overwritten the control's round 1 Python transcript) |
| 12-07 11:36 | **data loss** | at 11:27:43, outside this round, benchmark folders (v1, v3, v4, v5) were deleted and restored from git. All untracked arm-q4w1204 files (≈30 transcripts, the session and summary tables) and today's rows in tracked files (tokrate, overflow, T5) are gone. ext4, no snapshot, not in the Trash (finding 9) |
| 12-07 11:39 | record | the 26 session rows rebuilt from the live monitor events, the 11:24 comparison and the 11:22 report kept in `results/lost-q4w1204/` (commit 916fe51). Not booked |
| 12-07 11:40 | restart | new arm **q4w1207**: steps 4–6 again (profile, s15 with T5, summary probe and 3 rounds, control speed, needle at 90%, report). s15 now stops below 5 GB free; the chain stops if s15 leaves out any model. `results/backup-loop.sh` copies the result files to `~/bench-backup-v7-q4w1207/` every 60 s |
| 12-07 11:50 | P3 | arm q4w1207 profile: tokrate Qwen4 77.1 / 74.5 / 63.2 tok/s, control 127.5 / 126.9 / 111.8 (same as 10:06 within 2%); needle PASS at 146968, 147480 and **306258 tokens (93%)** |
| 12-07 11:52 | P4 | T5 x8: **Qwen4 6/8 (below 7/8: not ranked, rule)**, control 8/8, KAT 8/8. Both misses read: Qwen4 asks for the file content in text and makes no tool call (`end_turn`), the same as the 10:12 miss. Real, not the harness. Both arms: Qwen4 13/16 |
| 12-07 12:00 | P4 | summary probe cold / repeat / extend: Qwen4 14 / 15 / 16 of 16 (cold wall 120 s), control 15 / 15 / 15 (108 s), KAT 16 / 15 / 16 (71 s) |
| 12-07 12:20 | P4 | **round 1 done (q4w1207).** Python / Qt/C++ / GitLab: Qwen4 18/18 248 s, 14/14 459 s, 15/15 61 s; control 17/18 43 s, 7/14 95 s, 11/15 20 s; KAT 16/18 42 s, 10/14 74 s, 15/15 35 s |
| 12-07 12:43 | P4 | **round 2 done.** Qwen4 18/18 218 s, 14/14 410 s, 15/15 43 s; control 17/18 53 s, 7/14 401 s (160k thinking chars), 14/15 20 s; KAT 17/18 37 s, 10/14 93 s, 14/15 31 s |
| 12-07 13:03 | P4 | **round 3 done, no void run.** Qwen4 18/18 302 s, 14/14 488 s, 15/15 77 s; KAT 17/18 35 s, 11/14 78 s, 14/15 28 s; control 17/18 46 s, 11/14 94 s, 13/15 20 s |
| 12-07 13:07 | P3–P6 | control speed after: 127.0 / 131.5 / 112.0 tok/s (no drop); needle at 306258 tokens PASS again; P5 leak scan 0 of 27; report: "Do not use Qwen4 here: it fails the tool-call gate". Chain DONE |

## Open findings (12-04, checked 12-07)

1. **Benchmark window rule was wrong (harness defect, fixed 12-07).** `bench_ctx` took the slope over all loaded rows, spilled ones too. The slope came out too flat, and the floor 131072 won. Fix: resident rows only, and no headroom (rule 5). The window is now MAX = 327680.
2. **"Resident" does not mean "all weights in VRAM" (explained, not a defect).** Ollama reports 24.6–25.2 GB at 100% GPU for 36.08 GB of weights. The ~11 GB difference fits the 20B n-gram embedding, a lookup table that llama.cpp keeps in host RAM. It is how the box runs the model. Rule 1 (`size_vram == size`) still holds for the part Ollama puts on the GPU.
3. **VRAM is not short (closed 12-07).** The control (32.74 GB) and KAT (32.51 GB) load 100% GPU at 262144 today. So Ollama has at least 32.7 GB free, and the webcam job takes only 1.2 GB (owner). The spill at 360448 is Ollama's own estimate for `qwen4exp`: its total jumps from 25.2 GB to 38.9 GB. The cause is open; it does not change MAX.
4. **Speed (partly closed).** The control runs at 128–134 tok/s today, so the box and the GPU share are not slow. Short replies give low tok/s (47 tok/s for the control on 64 tokens). The 12-04 Qwen4 smoke numbers (28 and 71 tok/s) are likely short-reply numbers too. Step 4 measures Qwen4 with `tokrate.sh`.
5. **Thinking text short in the smoke (closed 12-07 10:29).** The smoke gave 0–28 chars. The first Claude Code session gave 110381 thinking chars. Thinking works; the smoke task is too simple to cause it.
6. **The 90% needle was sized wrong (harness defect, 12-07).** The chain assumes 1.5 tokens per word (`W = MAX * 9 / 15`). Qwen4 uses ~1.84 tokens per word here, so 196614 words became ~361k tokens and got HTTP 400. `needle-v2.sh` exits 0 on that error, so the chain did not stop. Not a model result. The largest passing needle is 181080 tokens (55% of the window); the summary task needs ~150k. **Fixed 12-07 10:40** (commit 337e12e): `v7lib.needle_words` sizes the needle at 1.84 tokens per word (160537 words for 327680). New chain step 6b runs it after the benchmark and stops without a PASS.
7. **Tool call inside the thinking block (model + Ollama parser, 12-07 11:02; counts as a result).** Qwen4 round 2 Qt/C++: it read all files, then thought 129k chars. It wrote its edit tool call as raw tool-call markup at the end of a 46k-char thinking block. The `qwen4exp` parser of Ollama 0.40.21 left it in the thinking. Claude Code got no tool call and an empty answer; the session ended at 500 s, empty patch, 2/14. The harness worked, and the model stayed 100% on the GPU. It is how the box runs Qwen4 today, so the run counts. P5 checks every Qwen4 transcript for the same pattern. Report it upstream after the round.
8. **/home was full (client side, 12-07 11:23–11:30).** Another project's coverage build (22 GB) and a 9.9 GB database filled /home to 0 bytes free. Claude Code could not write its transcript, so the control's round 3 Python run was void twice, and s15 left the control out. The harness booked it as void, not as a score: correct. Fixed by `cargo clean` (owner's choice). The control's round 3 runs again at 11:31, not interleaved with the others; the box state and the client are the same. Next round: check free space before each session.
9. **Result files deleted outside this round (12-07 11:27:43).** Benchmark folders were deleted and restored from git; the timing (during the disk-full question) suggests a clean-up to free space. Untracked results do not survive that. The lost arm is kept as a record (`results/lost-q4w1204/`), and the new arm q4w1207 measures again. Its files are copied outside the repo every 60 s. After the round: commit the result files after each stage.

## After the round (not done here)

1. Report finding 7 upstream (Ollama `qwen4exp` parser: tool call left inside the thinking block). Evidence: the q4w1204 Qt/C++ r2 transcript is lost; the reconstructed row and this README are the record.
2. Re-test T5 for Qwen4 after the next Ollama release or with a thinking-off arm, as a new arm.
3. Make s15 commit its result files after each stage, and give `gate-rerun.tsv` an arm column (review R9, R10).
4. Leftover untracked q4w1204 files from the stopped rerun are still in `ollamaClaudeCode_v4_tielCoder/results/`. Owner decides; nothing was deleted.

## Files

| file | what |
|---|---|
| `v7-chain.sh` | the whole round as one idempotent chain: wait for the upgrade, pull, ladder, profile, s15, report |
| `v7lib.py` | the pure logic: version check, tags, residency, smoke assessment, the verdict rule |
| `v7profile.py` | one smoke profile of a loaded tag (tool call, thinking, speed, residency) |
| `make_report.py` | `report.html` from the result files (also T5, summary probe, needle); never edit the HTML |
| `published.json` | the published benchmark values (claims) for the report |
| `p5_leakscan.py` | P5 check: thinking blocks that hold raw tool-call markup (finding 7) |
| `results/lost-q4w1204/` | the record of the lost arm (reconstructed rows, 11:24 comparison, 11:22 report); not booked |
| `results/*.sh` | the one-off helpers of 12-07 (follow-up, control rerun, backup loop) |
| `test_*.py` | the tests; `test_chain.py` runs the chain steps 1–3 against a fake Ollama server |

## Resume here

State (12-07 13:08): **round v7 is done.** Follow-up round: `ROUND_2026-12-07b.md` (new tasks LVGL/shell/Qt/QML: Qwen4 100% on all three; MTP off +36% speed; T5 8/8 with thinking on), interim review `review_20261208.md`. Arm q4w1207 is complete (markers `results/done-*`, all steps). The box is idle. The backup loop is stopped. The review is `review_20261207.md`.

Old notes: A detached follow-up (`results/followup-needle90.sh`, waits on the chain PID) restarts the chain once it ends with `V7-CHAIN-DONE`. The restart skips every finished step and runs only step 6b (needle at 90%) and the report. If the chain stops for another reason, the follow-up does nothing. Step 4 (profile) is done. Then step 6 (control speed again) and the report. Steps 1–3 are done (markers `results/done-upgraded`, `done-pulled`, `done-ladder`; `max_ctx` = 327680). The benchmark tag is `qwen4:35b-a3b-q4km-ctx327k-agentic`.

If the chain stopped:
1. Read the last lines of `results/v7.log`. Suspect the harness first.
2. Check that the box is idle and still on 0.40.21 (commands below).
3. Fix the cause with a test. Commit.
4. Restart the chain (command below). It skips every finished step.

Check the state:
```bash
curl --noproxy '*' -fsS http://192.168.100.67:11434/api/version   # must say 0.40.21 or newer
curl --noproxy '*' -fsS http://192.168.100.67:11434/api/ps        # {"models":[]} when idle
pgrep -af '^bash .*v7-chain\.sh'                                    # is the chain running?
tail -5 results/v7.log
python3 -m pytest -q                                               # all tests must pass
```

Start (or restart: it skips every finished step; a marker `results/done-*` per step):
```bash
cd ~/repos/codingWithGPT/ollamaClaudeCode_v7_qwen4_35b_a3b
setsid nohup systemd-inhibit --what=sleep:idle ./v7-chain.sh >/dev/null 2>&1 & disown
```
It sends a desktop note when the upgrade is seen, when it stops, and when `report.html` is ready.
