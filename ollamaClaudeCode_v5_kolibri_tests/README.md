# Kolibri Q3 experiment

[![Kolibri Q3 checks](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/kolibri-q3.yml/badge.svg)](https://github.com/marcelpetrick/codingWithGPT/actions/workflows/kolibri-q3.yml)

This experiment tests whether Kolibri-1 Q3_K_S can work as a coding agent on a shared 40 GB Ollama server. It compares Kolibri with a Qwen 3.6 control. See [the run record](KOLIBRI_Q3_RUN.md) for the plan, evidence, status and resume commands. See [the vision](vision.md) for the goal.

## Verdict (2026-11-05)

**Keep Qwen as the default coding agent.** Kolibri runs and finds facts in long prompts, but its tool calls are not reliable.

| Check | Kolibri Q3_K_S | Qwen 3.6 control |
| --- | --- | --- |
| Largest tested context at 100% GPU | 147,456 tokens | not searched, ran at 262,144 |
| Retrieval | passed at 131,506 prompt tokens | not measured here |
| Generation, 2,000-word prompt | 107.26 tokens/s | 127.75 tokens/s |
| Hard Python fixture, held-out tests | 18/18 in 3 of 3 runs, 389–809 s | 15–16 of 18, 48–62 s |
| T5 tool-call gate, strict | 3/8 | 3/3 |
| T1 tool-call gate | unresolved, 6 of 8 API responses were empty | see the dashboard |

## Use the model

The tested tag is `kolibri1:q3ks-ctx147456-nothink-ab` on `192.168.100.67:11434`. It uses a 147,456-token allocation and a corrected disabled-thinking prefix. The model was deleted from the server on 2026-11-18. Pull it with `pull-model.sh` and create the tag again before you send this request. `pull-model.sh` stops if the server does not run exactly Ollama 0.40.11. No script here creates this tag. Create it through `/api/create` with [kolibri-no-think.gotmpl](templates/kolibri-no-think.gotmpl) and `num_ctx` 147456.

```sh
curl --noproxy '*' -fsS http://192.168.100.67:11434/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"model":"kolibri1:q3ks-ctx147456-nothink-ab","messages":[{"role":"user","content":"Hello"}],"think":false,"stream":false}'
```

Tool-call reliability depends on the request mode. Check the dashboard before you use the tag as a coding agent.

## Run checks

Install Python 3.12, `coverage` 7.18.0, `ruff` 0.17.7 and ShellCheck. Run `./localPipeline.sh`. This checks shell syntax, ShellCheck, Python compilation and unit tests. It requires at least 95% statement coverage across the Python modules listed in `localPipeline.sh`. The tests do not contact the server.

## Dashboard

Open [dashboard.html](dashboard.html) in a browser. It is generated from the result files and uses the v4 dashboard style. Select a column heading to sort. The page reloads every 60 seconds. `dashboard_watch.py` updates the result snapshot and regenerates the page when a coding result arrives. Empty final TSV fields are shown as `-` in the dashboard snapshot; raw logs stay unchanged.

![Screenshot of the generated dashboard](screenshots/dashboard.png)

## Scripts

- `pull-model.sh` checks that the server is idle and downloads the selected model. It uses `results/pull.lock` to prevent duplicate local pulls.
- `after-pull.sh` waits on the pull lock and starts the residency probe. Run it only after starting the pull.
- `speed-probe.sh` runs three cold v4 throughput samples per prompt size for each model. It waits for the retrieval stage.
- `thinking-retry.sh` repeats v4 T1 with adaptive thinking as a separate arm. The retry keeps the original 4,000-token budget. Use `after-invalid` after reviewing an empty fidelity response.
- `fidelity-retry.sh` repeats v4 T10 up to eight times and saves full API responses. Use `after-native` after reviewing an interrupted deep gate.
- `deep-probe.sh` runs the v4 multi-turn and long-context tool gates after coding sessions.
- `parser-arm.sh` tests Ollama’s Qwen3 thinking parser as a separate T1 arm.
- `native-tool-probe.sh` checks one native Ollama tool call at temperature zero.
- `raw-diagnostic.sh` tests a T1-shaped raw prompt without the chat tool parser.
- `reasoning-arm.sh` tests the official disabled-reasoning instruction as a separate T1 arm.
- `bilingual-probe.sh` waits for the adaptive-thinking gate, then starts `bilingual.py`. Use `after-raw` after reviewing an interrupted gate.
- `bilingual.py` runs paired English and German arithmetic prompts with exact-answer scoring.
- `gate_score.py` checks tool names and required argument values for T1 and T5.
- `patch_v4_gate.py` applies those checks to a copied v4 gate runner.
- `make_dashboard.py` generates the sortable dashboard from result files.
- `dashboard_watch.py` updates the dashboard on filesystem events while the benchmark runs.
- `coding-bench.sh` runs the v4 easy and hard fixtures in the existing sandbox image. It waits for the tool battery.
- `agentic-battery.sh` runs v4 gates T2, T4, T5 and T8–T11 on both models. It waits for the near-limit test.
- `near-limit.sh` waits for completed speed tests and retries retrieval below the overflow point.
- `needle-probe.sh` runs the v4 retrieval ladder with stricter error checks.
- `gate-reliability.sh` repeats v4 T1 or T5 up to eight times and keeps the raw responses. It stops and saves the raw response when API content is empty.
- `agentic-smoke.sh` runs the v4 T1 gate with strict scoring once at the measured context. Pass a model tag and result label to test a separate variant.
- `after-residency.sh` waits for the ladder and starts `refine.py`.
- `refine.py` searches the remaining context interval in steps of 1,024 tokens.
- `residency.py` checks the server, tests context sizes and writes `results/residency.jsonl`. It resumes matching results and refuses to unload another model.
- `localPipeline.sh` runs the local checks.
- `test_needle_guard.py` checks that uncalibrated retrieval depths stop before server access.
- `test_gate_safety.py` checks fail-fast handling for empty gate responses.
- `test_gate_score.py` and `test_patch_v4_gate.py` check the strict gate rules.
- `test_bilingual.py` checks bilingual scoring and server safety.
- `test_dashboard.py` and `test_dashboard_watch.py` check report data and live updates.
- `test_coding_patch.py` checks the copied harness patch and failing-test handling.
- `test_fixture_baseline.py` checks scoring when a model commits fixture changes.
- `test_pull.py` checks that failed preflight reads stop the pull.
- `test_refine.py` checks the context search.
- `test_residency.py` tests the probe with mocked responses and a local HTTP server.

- `docker-check.sh` builds an image that serves the dashboard and checks it on a local port. The run record lists the Docker files as not validated.

The scripts write to `results/`, which is not in git. The saved data is in `measurements/`. The scripts use `192.168.100.67:11434`. Do not run them while another user occupies the server. Check `results/pull.log` and `results/chain.log` after a detached run. The probe stops on errors or the first GPU spill. A successful allocation does not establish retrieval or tool-use quality.

The experiment code is GPL-3.0-or-later. The model and upstream runtimes have separate licenses. See [LICENSE](../LICENSE) and the model publisher's license.
