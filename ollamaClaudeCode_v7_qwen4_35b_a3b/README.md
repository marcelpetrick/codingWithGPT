# v7: Qwen4-35B-A3B on the Ollama box

This file is the living document of the task. It holds the verdict, the plan, the status and the
"Resume here" section. The report (`report.html`) is generated from the result files.

## Verdict

None yet. **Paused on 12-04 15:35 until next week (owner).** The chain stopped by hand in step 4, because two results look wrong. Check them before the benchmark runs. See "Open findings" below.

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

### Published benchmark values (claims, not our measurements)

| benchmark | Qwen4-35B-A3B | Qwen3.6-35B-A3B | source |
|---|---|---|---|
| SWE-bench Verified | not published | 73.4 | vendor card (3.6) |
| SWE-bench Pro | not published | 49.5 | vendor card (3.6) |
| Terminal-Bench 4.1 | 21.2 | not comparable (TB 2.0: 51.5) | AA (4), vendor (3.6) |
| Deep SWE | 61.8 (community entry) | not published | HF eval results |
| LiveCodeBench v6 | not published | 80.4 | vendor card (3.6) |
| GPQA Diamond | 86.9 (community entry) | 86.0 vendor, 84.1 AA | HF, AA |
| AA HLE-Diamond | 11.1% | 6.9% | Artificial Analysis |
| AA MMMU-Pro | 76% | 75% | Artificial Analysis |
| AA output speed (Alibaba API) | 218 tok/s | 95 tok/s | Artificial Analysis |

The Qwen4 benchmark table on the card is an image, and the blog did not load. There is no
like-for-like coding number yet. That is the reason to measure here.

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
| P1 | **owner:** upgrade `.67` from 0.40.11 to 0.40.21 (the only version that loads `qwen4exp`) | 10 min | **waiting: the colleague who runs `.67` does the upgrade** |
| P2 | pull `qwen4:35b-a3b-q4_K_M` (37 GB) | 20 min | open |
| P3 | window ladder: bake and load 1048576, 786432, 524288, 393216, 262144, 200000, 160000, 131072; the first at 100% GPU with the full `context_length`, then bisection toward the failing rung above in 32768-token steps, gives MAX. Then profile: smoke (tool call, thinking chars, gen tok/s), `tokrate.sh` (Qwen4 and qwen3.6 on the new version), overflow past MAX, needle at ~90% of MAX | 40 min | open |
| P4 | measure: s15 harness, arm `q4w1204`, n=3, tag at MAX: Qwen4, qwen3.6 control, KAT champion. Same client, same server state | ~2 h, detached | open |
| — | P2–P4 and the report run as one chain: `v7-chain.sh`. It waits for the upgrade by itself | — | ready, tested |
| P5 | read every failure and void run in the transcripts; then believe the score | 30 min | open |
| P6 | `make_report.py` → `report.html` (sortable, (i) per column and per model, published values section); verdict; review file; commit | 45 min | open |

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
5. **Shared GPU (12-04 13:20):** another program (a webcam job) now uses GPU time and VRAM on `.67`.
   The benchmark window is MAX minus 2 GB of VRAM, converted to tokens with the slope of the
   ladder (`v7lib.bench_ctx`), on the 32768 grid. The control's speed is measured before and after the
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

## Open findings (12-04, check these first next week)

1. **Benchmark window rule is wrong (harness defect, confirmed).** `bench_ctx` takes the slope over all loaded rows, spilled ones too. Ollama reports odd sizes for spilled loads (28 GB at 1M, 38 GB at 393k). The slope came out too flat, so 2 GB of headroom became 444k tokens and the floor 131072 won. Fix: use the resident rows only. Even then the resident slope is ~9 KB/token, so 2 GB = ~220k tokens, and the rule still gives 131072. Decide instead between 262144 and 327680 (both resident).
2. **"Resident" may not mean "all in VRAM".** Ollama reports 23.5–25.2 GB at 100% GPU, but the weights are 36.08 GB. About 11 GB is not counted. It is probably the 20B n-gram embedding, held in host RAM. `/api/ps` shows `parameter_size 56.4B` and `runner llamacpp`. Check the server log or `nvidia-smi` on the box.
3. **The cliff is not linear.** 327680 loads at 25.2 GB; 360448 spills with only 24.7 GB on the GPU. Ollama therefore had about 25 GB of VRAM free, not ~35.5 GB. The webcam job may use ~10 GB. If so, the control (32.74 GB at 262144) and KAT may no longer fit, and the comparison is not fair.
4. **Speed is low and unstable.** Smoke speed: 28 tok/s at 131072, 71 tok/s at 327680 (control on 13:11: 129–135; published: 218). Possible causes: part of the model on the CPU, the webcam job using the GPU, or a cold start. Measure with `tokrate.sh` on the control and on Qwen4, twice each.
5. **Thinking text was empty or short** (0 and 28 chars) with `think: true`. Check that thinking is on and parsed for `qwen4exp`.

## Files

| file | what |
|---|---|
| `v7-chain.sh` | the whole round as one idempotent chain: wait for the upgrade, pull, ladder, profile, s15, report |
| `v7lib.py` | the pure logic: version check, tags, residency, smoke assessment, the verdict rule |
| `v7profile.py` | one smoke profile of a loaded tag (tool call, thinking, speed, residency) |
| `make_report.py` | `report.html` from the result files; never edit the HTML |
| `published.json` | the published benchmark values (claims) for the report |
| `test_*.py` | 31 tests; `test_chain.py` runs the chain steps 1–3 against a fake Ollama server |

## Resume here

State (12-04 15:45): **paused until next week.** `.67` runs 0.40.21. No chain runs. The box is idle. Steps 1–3 are done (markers `results/done-upgraded`, `done-pulled`, `done-ladder`; `max_ctx` = 327680). Step 4 (profile) is not done. A webcam job shares the GPU (rule 5).

Next week, in this order:
1. Check that the box is idle and still on 0.40.21 (commands below).
2. Ask the colleague for `nvidia-smi` output while the webcam job runs (finding 3).
3. Load the control and read `/api/ps`. If it spills, stop: the comparison is not fair while the webcam job runs.
4. Check findings 2, 4 and 5.
5. Fix `bench_ctx` in `v7lib.py` (finding 1) with a test. Commit. The chain recomputes `results/bench_tag` from `ladder.tsv` on each start.
6. If the webcam job changed its VRAM use, delete `results/done-ladder` and `results/max_ctx` to measure the ladder again.
7. Restart the chain (command below).

Check the state:
```bash
curl --noproxy '*' -fsS http://192.168.100.67:11434/api/version   # must say 0.40.21 or newer
curl --noproxy '*' -fsS http://192.168.100.67:11434/api/ps        # {"models":[]} when idle
pgrep -af '^bash .*v7-chain\.sh'                                    # is the chain running?
tail -5 results/v7.log
python3 -m pytest -q                                               # 31 passed
```

Start (or restart: it skips every finished step; a marker `results/done-*` per step):
```bash
cd ~/repos/codingWithGPT/ollamaClaudeCode_v7_qwen4_35b_a3b
setsid nohup systemd-inhibit --what=sleep:idle ./v7-chain.sh >/dev/null 2>&1 & disown
```
It sends a desktop note when the upgrade is seen, when it stops, and when `report.html` is ready.
