# Claude Code with Local Ollama Server

Use Claude Code against the local network Ollama server without touching your regular Claude Code setup.

## Quick overview

This is the first round (2026-05): which local model can drive Claude Code on a 12 GB GPU?
The answer was `qwen3.5:9b-ctx80k`. For the newest results, see the later rounds, for example
[`ollamaClaudeCode_v4_tielCoder`](../ollamaClaudeCode_v4_tielCoder/README.md).

- **Use it:** add the aliases from [Setup](#setup--keep-both-modes-working), then run `claude-ol`.
- **Benchmark all models on the server:** run `./benchmark.sh`. It needs `curl`, `jq` and `bc`.
  Edit `SERVER`, `TIMEOUT` and `PROMPT` at the top of the script. The `--timeout` argument in its
  usage comment is not implemented.

| File | Content |
|---|---|
| [`LOCAL_OLLAMA_BACKEND.md`](LOCAL_OLLAMA_BACKEND.md) | The same setup with Ollama on your own machine |
| [`OLLAMA_PULL.md`](OLLAMA_PULL.md) | Pull models onto the remote server, test tool use |
| [`debugging.md`](debugging.md) | Why requests hung: the server ran on the CPU only |
| [`LOCAL_OLLAMA_SERVER.md`](LOCAL_OLLAMA_SERVER.md) | First model list of the server |

## Server info

| | |
|---|---|
| Address | `http://192.168.100.37:11434` |
| Ollama version | `0.24.0` |
| Inference | GPU-accelerated (fixed with Ollama 0.24.0 upgrade) |

---

## Tool-use compatibility — critical

Not all models work with Claude Code. Claude Code relies on structured `tool_use`
API response blocks. Tested results:

| Model | Tool use | Notes |
|---|---|---|
| `qwen3.5` family | **✓ works** | Proper `tool_use` blocks, stop_reason=tool_use |
| `mistral-nemo:12b` | **✓ works** | Confirmed — both base and ctx20k variant |
| `qwen2.5-coder` family | **✗ broken** | Returns raw JSON text, stop_reason=end_turn |
| `codestral:22b` | **✗ broken** | Returns nothing — stop_reason=None, empty content |

**Use qwen3.5 or mistral-nemo.** Tool-use compatibility is a training-level
property that cannot be fixed by changing context windows or quantization.

This is the failure with `qwen2.5-coder:7b-ctx32k`. The model prints the `Write` call as JSON text,
and no file is written:

<img src="failingOutput.png" alt="Terminal with Claude Code and qwen2.5-coder:7b-ctx32k: the answer is a raw JSON Write call instead of a tool call" width="700">

---

## Context window analysis — qwen3.5:9b

Tested every context variant to find the VRAM ceiling on this GPU.
Speed is **flat** from ctx4096 to ctx80k — zero cost for more context while
the model fits in VRAM. ctx96k crosses the line and pays a 33% speed penalty.

| Context | VRAM | Speed | Fit |
|---|---|---|---|
| 4,096 (default) | 8.80 GB | 45.4 tok/s | fully GPU |
| 32,000 | 9.97 GB | 45.7 tok/s | fully GPU |
| 65,536 | 11.48 GB | 45.7 tok/s | fully GPU |
| **81,920** | **12.22 GB** | **45.8 tok/s** | **fully GPU ← sweet spot** |
| 98,304 | 13.07 GB | 30.8 tok/s | SPLIT (−33% speed) |

KV cache grows at ~0.045 GB per 1k tokens. GPU usable VRAM: ~12.22 GB.
`qwen3.5:9b-ctx80k` is the recommended variant — maximum context with no penalty.

![Terminal table of context size, VRAM and speed for qwen3.5:9b, with ctx80k marked as the sweet spot](qwen3.59b_ctx80k.png)

---

## Benchmark — run 5 (2026-05-29, full clean run, all models, zero timeouts)

Ollama 0.24.0 — 22 testable models. Clean server state, all models completed.

| Rank | Model | Speed | VRAM | Load | Tool use | Notes |
|---|---|---|---|---|---|---|
| — | `qwen3.5:0.8b` | 157.3 tok/s | 2.35/2.35 GB | 3230ms | ✓ | Too small |
| — | `qwen2.5-coder:7b` | 68.4 tok/s | 4.92/4.92 GB | 3721ms | ✗ | Tool use broken |
| — | `qwen2.5-coder:7b-ctx32k` | 68.4 tok/s | 8.12/8.12 GB | 3443ms | ✗ | Tool use broken |
| **1** | **`qwen3.5:9b-ctx80k`** | **46.0 tok/s** | **12.22/12.22 GB** | **11861ms** | **✓** | **Best: 80k ctx, fully GPU, sweet spot** |
| 2 | `mistral-nemo:12b-ctx20k` | 46.7 tok/s | 11.47/11.47 GB | 4385ms | ✓ | 20k ctx, fully GPU, fast |
| 3 | `mistral-nemo:12b` | 46.7 tok/s | 7.68/7.68 GB | 5152ms | ✓ | ctx4096 too small for Claude Code |
| 4 | `qwen3.5:9b-ctx64k` | 45.3 tok/s | 11.48/11.48 GB | 9905ms | ✓ | Superseded by ctx80k |
| 5 | `qwen3.5-ctx32k:9b` | 45.7 tok/s | 9.97/9.97 GB | 7059ms | ✓ | Superseded by ctx80k |
| 6 | `qwen3.5:9b` | 45.5 tok/s | 8.8/8.8 GB | 5832ms | ✓ | ctx4096 too small |
| — | `mrthp/omnicoder2` | 43.8 tok/s | 8.37/8.37 GB | 4490ms | ? | Verbose style |
| — | `qwen3:8b-q8_0` | 38.1 tok/s | 9.63/9.63 GB | 9229ms | ? | q8 quant, untested |
| — | `qwen3.5:9b-ctx96k` | 31.2 tok/s | 10.58/13.07 GB | 9805ms | ✓ | SPLIT — ctx80k is better |
| — | `qwen3-coder:30b` | 24.3 tok/s | 11.84/19.27 GB | 8382ms | ? | Split VRAM |
| — | `mistral-nemo:12b-ctx32k` | 20.8 tok/s | 11.62/14.47 GB | 9266ms | ✓ | SPLIT — ctx20k is better |
| — | `codestral:22b` | 13.7 tok/s | 11.58/13.87 GB | 78577ms | ✗ | Always split; tool use broken |
| — | `qwen3:14b-q8_0` | 7.7 tok/s | 11.51/16.9 GB | 7901ms | ? | Split VRAM; q8 too heavy |
| — | `codestral:22b-ctx32k` | 5.1 tok/s | 11.6/23.44 GB | 6322ms | ✗ | Severe split; tool use broken |
| — | `qwen2.5-coder:32b` | 3.6 tok/s | 11.5/21.44 GB | 5200ms | ✗ | Severe split; tool use broken |
| — | `qwen3.5:27b` | 0 tok/s | 11.63/23.73 GB | — | — | Thinking mode — no output |
| — | `qwen3.6:27b-q4_K_M` | 0 tok/s | 11.63/23.73 GB | — | — | Thinking mode — no output |
| — | `qwen3-vl:4b/8b` | — | — | — | — | SKIP (vision) |
| — | `qwen3-embedding:4b` | — | — | — | — | SKIP (embedding) |

### Notes

**codestral:22b** — model weights alone are ~13.5 GB, permanently split on this
GPU. Tool use broken (stop_reason=None). Not usable for Claude Code.

**ctx96k** — overflows VRAM by 1 GB, drops 33% in speed. ctx80k gives more context
and better speed.

---

## Benchmark — run 3 (2026-05-29, +mistral-nemo + codestral)

Ollama 0.24.0 — 20 models (added `mistral-nemo:12b`, `codestral:22b` and their
ctx32k variants). Only 1 model completed — all others chained-timeout.

**Root cause:** the 4 new models (codestral:22b-ctx32k, mistral-nemo:12b-ctx32k,
codestral:22b, mistral-nemo:12b) each triggered a model-swap from the previously
loaded `qwen3.5:9b-ctx64k`. Each swap took >180s (cold load from disk into VRAM),
each timeout left Ollama mid-swap, and every subsequent model queued behind the
stuck swap. Once the queue cleared, `qwen3.5:9b-ctx64k` — already resident in
VRAM — completed at 45.6 tok/s. Everything after it joined a new queue backlog.

| Model | Result | Notes |
|---|---|---|
| `codestral:22b-ctx32k` | TIMEOUT | First load, cold disk read, triggered model swap |
| `mistral-nemo:12b-ctx32k` | TIMEOUT | Queued behind stuck swap |
| `codestral:22b` | TIMEOUT | Same queue |
| `mistral-nemo:12b` | TIMEOUT | Same queue |
| `qwen3.5:9b-ctx64k` | **OK — 45.6 tok/s** | Already in VRAM — no swap needed |
| all others | TIMEOUT | Queued after qwen3.5 exhausted its slot |

After the run, `qwen3.5:9b-ctx64k` remained locked in VRAM (11.48 GB) with
`keep_alive` not expiring. Subsequent isolated tests of mistral-nemo and
codestral timed out at 240s. Server requires Ollama service restart to recover.
See `OLLAMA_PULL.md` for recovery procedure and retest instructions.

---

## Benchmark — run 2 (2026-05-29, GPU enabled)

Ollama 0.24.0 — GPU now active. 16 models, 3 skipped (vision/embedding).
Prompt: Sieve of Eratosthenes in Python, 300 tokens, 180s timeout.

| Rank | Model | Time | Speed | VRAM | Load | Tool use | Notes |
|---|---|---|---|---|---|---|---|
| — | `qwen3.5:0.8b` | 5.5s | 156.4 tok/s | 2.35/2.35 GB | 3223ms | ✓ | Too small for complex tasks |
| — | `qwen2.5-coder:7b-ctx32k` | 11.5s | 68.4 tok/s | 8.12/8.12 GB | 6476ms | **✗** | Fast but tool use broken |
| — | `qwen2.5-coder:7b` | 14.9s | 68.4 tok/s | 4.92/4.92 GB | 9829ms | **✗** | Fast but tool use broken |
| **1** | **`qwen3.5:9b-ctx64k`** | **17.1s** | **45.3 tok/s** | **11.48/11.48 GB** | **9942ms** | **✓** | **Best: tool use + ctx64k + fully GPU** |
| 2 | `qwen3.5:9b` | 18.9s | 45.6 tok/s | 8.8/8.8 GB | 11846ms | ✓ | Good; needs ctx32k custom model |
| 3 | `qwen3.5-ctx32k:9b` | 21.1s | 45.9 tok/s | 9.97/9.97 GB | 14071ms | ✓ | 32k ctx baked in |
| — | `mrthp/omnicoder2:latest` | 18.8s | 43.0 tok/s | 8.37/8.37 GB | 10454ms | ? | Verbose prose; untested for tool use |
| — | `qwen3:8b-q8_0` | 17.2s | 38.1 tok/s | 9.63/9.63 GB | 9012ms | ? | q8 quantization; untested |
| — | `qwen3-coder:30b` | 36.9s | 26.2 tok/s | 11.84/19.27 GB | 23841ms | ? | Split VRAM (~7.4 GB to CPU) |
| — | `qwen3:14b-q8_0` | 47.6s | 7.8 tok/s | 11.51/16.9 GB | 7904ms | ? | Split VRAM; q8 too heavy |
| — | `qwen2.5-coder:32b` | 119.2s | 3.6 tok/s | 11.5/21.44 GB | 33181ms | **✗** | Severe VRAM split + tool use broken |
| — | `qwen3.5:27b` | — | 0 tok/s | 11.63/23.73 GB | — | — | Thinking consumes all tokens |
| — | `qwen3.6:27b-q4_K_M` | — | 0 tok/s | 11.63/23.73 GB | — | — | Thinking consumes all tokens |
| — | `qwen3-vl:4b/8b` | — | — | — | — | — | SKIP (vision) |
| — | `qwen3-embedding:4b` | — | — | — | — | — | SKIP (embedding) |

---

## Benchmark — run 1 (2026-05-28, CPU-only, Ollama 0.22.0)

Historical. Server was running CPU-only (`size_vram: 0`) — all models ran in system RAM.

| Rank | Model | Time | Speed | Completes? |
|---|---|---|---|---|
| 1 | `qwen3-coder:30b` | 81s | 4.5 tok/s | ✓ |
| 2 | `qwen2.5-coder:7b` | 83s | 3.9 tok/s | ✓ |
| 3 | `qwen3.5:9b` | 104s | 3.2 tok/s | ✓ |
| — | all others | — | — | TIMEOUT |

GPU fix details in `debugging.md`.

---

## Recommended models for coding (current)

**Primary: `qwen3.5:9b-ctx80k`** — 46 tok/s, fully in VRAM (12.22 GB), 80k context.
Maximum context that fits completely on GPU — no speed penalty vs smaller variants.
Verified tool use. Default for `claude-ol`.

**Runner-up: `mistral-nemo:12b-ctx20k`** — 46.7 tok/s, fully in VRAM (11.47 GB),
20k context. Slightly faster, different model family (Mistral vs Qwen). Good second
opinion for complex tasks. Verified tool use. Use as `claude-ol-mistral`.

**Avoid: `codestral:22b`** — tool use broken, always split-VRAM, slow.

---

## Setup — keep both modes working

Add this alias to your `~/.zshrc`:

```shell
alias claude-ol='ANTHROPIC_AUTH_TOKEN=ollama ANTHROPIC_BASE_URL=http://192.168.100.37:11434 ANTHROPIC_API_KEY="" claude --model qwen3.5:9b-ctx80k'
alias claude-ol-mistral='ANTHROPIC_AUTH_TOKEN=ollama ANTHROPIC_BASE_URL=http://192.168.100.37:11434 ANTHROPIC_API_KEY="" claude --model mistral-nemo:12b-ctx20k'
```

Reload:

```shell
source ~/.zshrc
```

You now have these commands. The alias for `claude-ol-local` is in
[`LOCAL_OLLAMA_BACKEND.md`](LOCAL_OLLAMA_BACKEND.md):

| Command | Backend | Model |
|---|---|---|
| `claude` | Anthropic API | Claude (real) |
| `claude-ol` | Network Ollama (192.168.100.37) | `qwen3.5:9b-ctx80k` |
| `claude-ol-mistral` | Network Ollama (192.168.100.37) | `mistral-nemo:12b-ctx20k` |
| `claude-ol-local` | Local Ollama (localhost) | `qwen3.5:4b-ctx32k` |

## Usage

```shell
# Default — qwen3.5:9b at 80k context
claude-ol

# Alternative — mistral-nemo at 20k context
claude-ol-mistral

# Inline without alias
ANTHROPIC_AUTH_TOKEN=ollama ANTHROPIC_BASE_URL=http://192.168.100.37:11434 ANTHROPIC_API_KEY="" claude --model qwen3.5:9b-ctx80k

# Headless
claude-ol -p "how does this repository work?"
```

## Verify the server is reachable

```shell
curl http://192.168.100.37:11434/api/version
# → {"version":"0.24.0"}

# List available models
curl http://192.168.100.37:11434/api/tags | jq '.models[].name'

# Check GPU usage
curl -s http://192.168.100.37:11434/api/ps | \
  jq -r '.models[] | "\(.name)  \(.size_vram/1e9)/\(.size/1e9) GB in VRAM"'
```

## How it works

Claude Code connects to any Anthropic-compatible API. Ollama exposes one at
`http://<host>:11434`. Three env vars redirect the traffic:

- `ANTHROPIC_BASE_URL` — points to the Ollama server instead of Anthropic's API
- `ANTHROPIC_AUTH_TOKEN=ollama` — placeholder; Ollama doesn't validate tokens
- `ANTHROPIC_API_KEY=""` — clears the real key so it isn't sent accidentally

Your normal `claude` command is untouched because it reads the real
`ANTHROPIC_API_KEY` from the environment as usual.

## Known limit

These aliases set only the main model. Subagents and background calls ask for other model names and fail
with HTTP 404. Set `ANTHROPIC_DEFAULT_HAIKU_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL` and
`ANTHROPIC_DEFAULT_OPUS_MODEL` to the same local tag. Details:
[`shell_aliases.md` of v3](../ollamaClaudeCode_v3_qwen3.8/shell_aliases.md).
