#!/usr/bin/env python3
"""B2 of round v7b: generation speed of Qwen4 per MTP draft depth (draft_num_predict).

One tag per depth, same weights, same window, same sampler. For each tag: one warm-up,
then REPS rounds of three code prompts, round-robin over the tags, so slow drift of the box
hits all depths alike. Writes one row per request to results/mtp-screen.tsv.
A failed request stops the run; it is never booked as a row (AGENTS.md)."""
import json, sys, time, urllib.request
HOST = "http://192.168.100.67:11434"
TAGS = {d: f"qwen4:35b-a3b-q4km-ctx327k-{'agentic' if d == 4 else 'mtp%d' % d}" for d in (0, 2, 4, 6)}
PROMPTS = {
    "py": "Write a complete Python module with a class LruCache (get, put, capacity, eviction order) and pytest tests for it.",
    "cpp": "Write a complete C++17 header-only ring buffer template with push, pop, full, empty, iterators, and a small main() that tests it.",
    "sh": "Write a robust bash script that rotates log files in a directory: keep N newest, gzip the rest, dry-run flag, usage text, set -euo pipefail.",
}
REPS = int(sys.argv[1]) if len(sys.argv) > 1 else 2
OUT = "results/mtp-screen.tsv"

def chat(model, prompt, num_predict=1500):
    body = {"model": model, "stream": False, "keep_alive": "10m", "think": True,
            "messages": [{"role": "user", "content": prompt}], "options": {"num_predict": num_predict}}
    req = urllib.request.Request(HOST + "/api/chat", data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=900))
    if "error" in d or not d.get("eval_count"):
        raise SystemExit(f"STOP: bad reply from {model}: {str(d)[:200]}")
    return d

def unload(model):
    body = {"model": model, "keep_alive": 0}
    urllib.request.urlopen(urllib.request.Request(HOST + "/api/generate", data=json.dumps(body).encode(), headers={"content-type": "application/json"}), timeout=120).read()

def main():
    with open(OUT, "a") as f:
        if f.tell() == 0:
            f.write("date\tdepth\tmodel\trep\tprompt\teval_tok\tgen_tps\n")
        for rep in range(1, REPS + 1):
            for depth, tag in TAGS.items():
                chat(tag, "hi", 8)  # warm-up, not booked
                for name, prompt in PROMPTS.items():
                    d = chat(tag, prompt)
                    tps = d["eval_count"] / d["eval_duration"] * 1e9
                    row = [time.strftime("%m-%d %H:%M"), depth, tag, rep, name, d["eval_count"], round(tps, 1)]
                    f.write("\t".join(map(str, row)) + "\n"); f.flush(); print(*row, flush=True)
                unload(tag)

if __name__ == "__main__":
    main()
