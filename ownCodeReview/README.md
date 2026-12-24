# Own code review with local Ollama

A script that sends the files of your last Git commit to an Ollama server and writes a Markdown review. The review focuses on C++, Qt and QML, and the code stays on your own network.

**Status: work in progress.**

## Run

You need Python 3.9 or later, `git`, and a reachable Ollama server with a model. The scripts use only the standard library.

```bash
python3 main.py --host http://localhost:11434 --directory=/path/to/repo --out review.md --v
python3 list_models.py --host http://localhost:11434
python3 list_models.py --host http://localhost:11434 --benchmark --verbose
```

Without `--host`, both scripts use the LAN address in `DEFAULT_HOST`. Change it for your network.

`--directory` selects the repository and limits the review to that subdirectory. The default is the current directory.

### main.py options

| Option | Default | Meaning |
|---|---|---|
| `--model` | see below | Ollama model name |
| `--out` | standard output | Report file |
| `--max-chars` | 60000 | Characters sent per file; the rest is cut |
| `--include-nontext` | off | Also send binary files |
| `--timeout`, `--retries` | 900 s, 4 | HTTP limit per request and retries |
| `--backoff-base`, `--backoff-max`, `--jitter` | 0.6, 8.0, 0.25 s | Retry delay |
| `--v` | off | Progress on standard error |

The script selects the model in this order: `--model`, `$OLLAMA_MODEL`, a random model with "coder" in its name, the first model on the server.

The review prompt is `REVIEW_PROMPT` in `main.py`. It asks for the top 5 critical issues.

### list_models.py

It lists the models on the server. With `--benchmark`, it sends one request to each model. Set the size with `--input-tokens` (1000), `--num-predict` (128) and `--timeout` (60 s).

## Benchmark result

```text
python3 list_models.py --benchmark --verbose
llama3.1:8b | wall=14232ms | gen=80tok | 65.5 tok/s || total=14225ms load=12453ms prompt_eval=394ms(843tok) eval=1222ms(80tok)
qwen3-coder:30b | wall=12550ms | gen=54tok | 24.9 tok/s || total=12519ms load=7769ms prompt_eval=2516ms(841tok) eval=2168ms(54tok)
qwen3:8b | wall=13197ms | gen=128tok | 59.2 tok/s || total=13179ms load=10473ms prompt_eval=432ms(843tok) eval=2164ms(128tok)
qwen3:4b | wall=6404ms | gen=128tok | 94.1 tok/s || total=6365ms load=4632ms prompt_eval=270ms(843tok) eval=1360ms(128tok)
freehuntx/qwen3-coder:14b | wall=8864ms | gen=50tok | 34.5 tok/s || total=8846ms load=6575ms prompt_eval=757ms(845tok) eval=1449ms(50tok)
qwen3-vl:4b | wall=9767ms | gen=128tok | 93.9 tok/s || total=9729ms load=7990ms prompt_eval=273ms(843tok) eval=1363ms(128tok)
qwen3-vl:8b | wall=10970ms | gen=128tok | 61.2 tok/s || total=10934ms load=8302ms prompt_eval=430ms(843tok) eval=2092ms(128tok)
qwen2.5vl:7b | wall=15211ms | gen=27tok | 28.2 tok/s || total=15192ms load=13270ms prompt_eval=874ms(852tok) eval=956ms(27tok)
qwen3-embedding:4b: HTTPError 400 Bad Request {"error":"\"qwen3-embedding:4b\" does not support generate"}
qwen3:14b | wall=13808ms | gen=128tok | 34.5 tok/s || total=13790ms load=9211ms prompt_eval=759ms(841tok) eval=3710ms(128tok)
DC1LEX/nomic-embed-text-v1.5-multimodal:latest: HTTPError 400 Bad Request {"error":"\"DC1LEX/nomic-embed-text-v1.5-multimodal:latest\" does not support generate"}
nomic-embed-text-v1.5-multimodal:latest: HTTPError 400 Bad Request {"error":"\"nomic-embed-text-v1.5-multimodal:latest\" does not support generate"}
```

Verdict: `qwen3:4b` is best suited for these experiments. The author recorded a runtime of about 4 s. The log above shows `wall=6404ms`. The benchmark measures speed only. It does not show if a review is helpful.

## Other files

- [`functional_requirements.md`](functional_requirements.md): the original task text.
- [`1st_review.md`](1st_review.md): sample review output.
- [`2nd_review.md`](2nd_review.md): verbose log of one run.
- [`llm_compat_output.md`](llm_compat_output.md): the files of this directory joined into one text.

## Known limits

- The script reviews whole files as they are in the working tree. It does not review the diff of the commit.
- All file types get the C++/Qt prompt.
- The list of server models always goes to standard output. Use `--out` to keep it out of the report.
- The script does not set the model context size. The server default can cut long files.
