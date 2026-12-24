# ollamaClaudeCode_v1

Benchmark scripts and results that answer one question: which local Ollama model can drive Claude Code on a given server? The scripts measure speed, GPU memory placement, usable context and tool calling.

This is rounds 1 and 2, from August 2026. For the current verdict, see the later [v4 round](../ollamaClaudeCode_v4_tielCoder/README.md).

## Verdict (2026-08-06)

Use `qwen3.6:35b-a3b-q4_K_M` with `num_ctx 262144`, `temperature 0` and `presence_penalty 0`. It ran at 127.2 / 131.5 tok/s (short / long prompt), with 33.08 GB fully in VRAM. The server had 36.1 GB usable VRAM and Ollama 0.32.5.

Selected rows from [`eval/rows.tsv`](eval/rows.tsv):

| Model | VRAM GB | tok/s S | tok/s L |
|---|---|---|---|
| `qwen3.6:35b-a3b-q4_K_M-agentic` | 33.08 | 127.2 | 131.5 |
| `qwen3.6:35b-a3b-q4_K_M-ctx256k` | 33.08 | 82.2 | 84.4 |
| `qwen3.5:9b-ctx80k` | 8.79 | 65.1 | 67.3 |
| `qwen3.6:27b-q4_K_M-ctx128k` | 30.43 | 27.8 | 28.0 |
| `qwen3.6:27b-q8_0-ctx60k` | 32.87 | 18.1 | 18.2 |
| `qwen3.6:27b-mtp-q8_0-ctx128k` (split to CPU) | 32.07 of 36.65 | 11.1 | 5.6 |

Main findings:

- A model without a fixed `num_ctx` got 16384 tokens through `/v1/messages`. Tool calls stopped past that point, with no error.
- `presence_penalty 1.5`, the vendor default, cost about 35% of generation speed.
- A model with 4.58 GB outside VRAM ran 5.3 times slower on the long prompt.
- Tool gates T1 to T6 ran once per model. Read a single pass or fail with care.

## Documents

| File | Content |
|---|---|
| [`evaluation.pdf`](evaluation.pdf) | One-page summary ([HTML](evaluation.html)) |
| [`review2.md`](review2.md) | Round 2: model matrix, findings and method |
| [`review.md`](review.md) | Round 1: comparison of the two servers |
| [`ollamaFarm.md`](ollamaFarm.md) | Manual for the live server monitor |
| [`fitting_models.md`](fitting_models.md) | Model proposal before round 2, partly replaced |
| [`RESUME.md`](RESUME.md) | Restart notes; the top part lists open items |
| [`plan.md`](plan.md) | Original plan (historical) |

## Usage

Requirements: `bash`, `curl`, `jq`, `bc`, `awk`, `column`, `python3` and a reachable Ollama server. `make-onepager.py` also needs `chromium`.

The scripts load and unload models on the server. Do not run them while other people use it.

```bash
./benchmark.sh --host <host> --models <model> --think-off
./evaluate.sh <host> <model>          # speed, tool use, VRAM, context limit
./agentic-test.sh <host> <model>      # seven tool and context tests
./ollamaFarm.sh -H <host>             # live monitor
```

`benchmark.sh` also takes `--port`, `--profile "S L"`, `--cold-timeout`, `--warm-timeout` and `--outdir`. Separate several models with commas. Without `--models`, it tests every model on the server, except those with a name that matches `embedding`, `-vl:` or `flux`.

| Script | Purpose | What to set |
|---|---|---|
| `run-matrix.sh` | `evaluate.sh` and `agentic-test.sh` for a list of models, detached | `HOST` variable, `MODELS` in the script |
| `phase2.sh` | Follow-up runs after the matrix | Hosts and models in the script |
| `needle-retest.sh [host] [model]` | Repeat only the context recall tests | Arguments |
| `ctx-cliff.sh <model>...` | Find where input is cut and tool calls stop | Host in the script |
| `sampling-test.sh [N]` | Tool call pass rate per sampling setting | Hosts and models in the script |
| `pull-detached.sh <host> <model>` | Download one model to the server, detached | Arguments |
| `pull-queue.sh` | Download several models in sequence | `HOST` variable, `MODELS` in the script |
| `make-onepager.py` | Build `evaluation.html` and `evaluation.pdf` | `ONEPAGER_VERDICT`, `ONEPAGER_FINDINGS` |

## Known limits

- Several scripts have fixed private network addresses as default or only host.
- `agentic-test.sh` overwrites the result files of the tested model. `needle-retest.sh` edits `agentic/*.tsv` in place.
- `evaluate.sh` appends to `rows.tsv`. A second run of one model adds a second row.
- `make-onepager.py` overwrites the summary. Without the two variables, it has no verdict and no findings.
- `phase2.sh` waits for `matrix.log.done`. A file left from an earlier run lets it start at once.
- The header of `benchmark.sh` shows `--skip-cold-timeout`. The script rejects this option.
