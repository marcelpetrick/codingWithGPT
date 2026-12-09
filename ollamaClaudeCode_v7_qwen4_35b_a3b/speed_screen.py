#!/usr/bin/env python3
"""B6 of round v7b: maximum speed of Qwen4 on the box, per-tag knobs only (no server change).

Tags (same weights, window 327680, sampler of the MTP-off tag):
  base   = ...-ctx327k-mtp0               num_batch 512 (Ollama default), MTP off
  nb1024 = ...-ctx327k-mtp0-nb1024        num_batch 1024
  nb2048 = ...-ctx327k-mtp0-nb2048        num_batch 2048
  mtp1   = ...-ctx327k-mtp1               draft_num_predict 1
For each tag and rep (round-robin, so drift hits all tags alike): residency check, then
two long prefill prompts (unique first line: no prefix-cache hit) and three code prompts
for generation speed. One row per request in results/speed-screen.tsv.
A failed request, a spill or a short window stops the run; it is never booked (AGENTS.md)."""
import json, statistics, sys, time, urllib.request, uuid

HOST = "http://192.168.100.67:11434"
BASE_TAG = "qwen4:35b-a3b-q4km-ctx327k-mtp0"
CTX = 327680
TAGS = {
    "base": (BASE_TAG, None),
    "nb1024": (BASE_TAG + "-nb1024", {"num_batch": 1024}),
    "nb1536": (BASE_TAG + "-nb1536", {"num_batch": 1536}),
    "nb2048": (BASE_TAG + "-nb2048", {"num_batch": 2048}),
    "mtp1": ("qwen4:35b-a3b-q4km-ctx327k-mtp1", {"draft_num_predict": 1}),
}
PREFILL_WORDS = (9000, 35000)          # ~16k and ~64k tokens at ~1.84 tokens per word
GEN_PROMPTS = {
    "py": "Write a complete Python module with a class LruCache (get, put, capacity, eviction order) and pytest tests for it.",
    "cpp": "Write a complete C++17 header-only ring buffer template with push, pop, full, empty, iterators, and a small main() that tests it.",
    "sh": "Write a robust bash script that rotates log files in a directory: keep N newest, gzip the rest, dry-run flag, usage text, set -euo pipefail.",
}
OUT = "results/speed-screen.tsv"


def filler(words, nonce):
    """A long prompt; the nonce in the first line makes every request miss the prefix cache."""
    sent = ("The service svc{0} handles inbound requests and logs to shard {0}. ",
            "Retention for bucket b{0} is {0} days under the standard policy. ")
    parts, n, i = [f"Request id {nonce}. Read the notes below.\n"], 0, 0
    while n < words:
        s = sent[i % 2].format(i)
        parts.append(s); n += len(s.split()); i += 1
    parts.append("\nIn one sentence: what is the retention of bucket b7?")
    return "".join(parts)


def post(path, body, timeout=1800):
    req = urllib.request.Request(HOST + path, data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=timeout))


def chat(model, prompt, num_predict):
    d = post("/api/chat", {"model": model, "stream": False, "keep_alive": "10m", "think": True,
                           "messages": [{"role": "user", "content": prompt}], "options": {"num_predict": num_predict}})
    if "error" in d or not d.get("eval_count") or not d.get("prompt_eval_count"):
        raise SystemExit(f"STOP: bad reply from {model}: {str(d)[:200]}")
    return d


def resident(ps, model, ctx=CTX):
    """True only if the model is 100% on the GPU with the full window (rules 1 and 4 of v7)."""
    for m in ps.get("models", []):
        if m.get("name") == model or m.get("model") == model:
            return m.get("size_vram") == m.get("size") and m.get("context_length") == ctx
    return False


def ensure_tag(name, params):
    if params is None:
        return
    try:
        post("/api/show", {"name": name}, 60)
        return
    except Exception:
        pass
    d = post("/api/create", {"model": name, "from": BASE_TAG, "parameters": params, "stream": False}, 600)
    if d.get("status") != "success":
        raise SystemExit(f"STOP: could not create {name}: {d}")


def decide(base, cand, min_gain=0.10):
    """Rule B6: median at least min_gain higher and the ranges do not overlap."""
    if not base or not cand:
        return False
    return statistics.median(cand) >= (1 + min_gain) * statistics.median(base) and min(cand) > max(base)


def main(reps):
    for name, params in TAGS.values():
        ensure_tag(name, params)
    with open(OUT, "a") as f:
        if f.tell() == 0:
            f.write("date\tknob\tmodel\trep\tprompt\tprompt_tok\tprefill_tps\teval_tok\tgen_tps\tsize_vram_gb\n")
        nofit = set()
        for rep in range(1, reps + 1):
            for knob, (tag, _) in TAGS.items():
                if knob in nofit:
                    continue
                chat(tag, "hi", 8)  # load and warm-up, not booked
                ps = json.load(urllib.request.urlopen(HOST + "/api/ps", timeout=30))
                if not resident(ps, tag):
                    if knob == "base":
                        raise SystemExit(f"STOP: the base tag {tag} is not 100% GPU at {CTX}: {json.dumps(ps)[:300]}")
                    m = next((x for x in ps.get("models", []) if tag in (x.get("name"), x.get("model"))), {})
                    nofit.add(knob)  # 12-09: a tag that does not fit is a result ("nofit"), not a stop
                    row = [time.strftime("%m-%d %H:%M"), knob, tag, rep, "nofit", "-", "-", "-", "-",
                           f"{m.get('size_vram', 0) / 1e9:.2f}/{m.get('size', 0) / 1e9:.2f}"]
                    f.write("\t".join(map(str, row)) + "\n"); f.flush(); print(*row, flush=True)
                    post("/api/generate", {"model": tag, "keep_alive": 0}, 120)
                    continue
                vram = next(m["size_vram"] for m in ps["models"] if m.get("name") == tag or m.get("model") == tag) / 1e9
                jobs = [(f"pre{w // 1000}k", filler(w, uuid.uuid4().hex), 64) for w in PREFILL_WORDS]
                jobs += [(k, p, 1500) for k, p in GEN_PROMPTS.items()]
                for pname, prompt, npred in jobs:
                    d = chat(tag, prompt, npred)
                    pre = d["prompt_eval_count"] / d["prompt_eval_duration"] * 1e9
                    gen = d["eval_count"] / d["eval_duration"] * 1e9
                    row = [time.strftime("%m-%d %H:%M"), knob, tag, rep, pname, d["prompt_eval_count"],
                           round(pre, 1), d["eval_count"], round(gen, 1), round(vram, 2)]
                    f.write("\t".join(map(str, row)) + "\n"); f.flush(); print(*row, flush=True)
                post("/api/generate", {"model": tag, "keep_alive": 0}, 120)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 2)
