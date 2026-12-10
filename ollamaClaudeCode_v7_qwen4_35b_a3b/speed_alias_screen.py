#!/usr/bin/env python3
"""Step 0 of round v7c (plan.md): -mtp0 vs -best, alternating reps, empty box.

One request per rep per tag: a long prefill prompt (num_predict 0 measures the
prefill only) and a short generation prompt. Speeds come from the API response
fields, not from a clock around the request. Reps alternate tags so drift hits
both alike. A failed request is never booked (AGENTS.md): the script stops.
Rows go to results/speed-alias-rs1209.tsv.
"""
import json, os, statistics, sys, time, urllib.request, uuid

HOST = os.environ.get("RSTOP_HOST", "http://192.168.100.67:11434")
TAGS = {
    "mtp0": "qwen4:35b-a3b-q4km-ctx327k-mtp0",
    "best": "qwen4:35b-a3b-q4km-ctx327k-best",
}
REPS = 3
# ~16k tokens at ~1.84 tokens per word; a unique first line defeats the prefix cache.
PREFILL_WORDS = 9000
GEN_TOKENS = 256
GEN_PROMPT = "Write a complete Rust module: a bounded MPMC queue with tests."
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                   "results", "speed-alias-rs1209.tsv")


def post(path, body, timeout=600):
    req = urllib.request.Request(
        HOST + path, data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def unload(model):
    try:
        post("/api/generate", {"model": model, "keep_alive": 0}, timeout=60)
    except Exception:
        pass


def probe(tag):
    """One prefill and one generation speed for a tag; stops on any failure."""
    model = TAGS[tag]
    word = uuid.uuid4().hex
    prompt = word + "\n" + ("the quick brown fox jumps over the lazy dog. " * PREFILL_WORDS)
    t0 = time.time()
    pre = post("/api/generate", {
        "model": model, "prompt": prompt, "stream": False,
        "options": {"num_predict": 0}, "keep_alive": "5m"})
    t1 = time.time()
    gen = post("/api/generate", {
        "model": model, "prompt": GEN_PROMPT, "stream": False,
        "options": {"num_predict": GEN_TOKENS}, "keep_alive": "5m"})
    t2 = time.time()
    for resp, kind in ((pre, "prefill"), (gen, "gen")):
        if resp.get("error"):
            sys.exit(f"{tag} {kind}: server error: {resp['error']}")
    pre_tok = pre.get("prompt_eval_count", 0)
    pre_ns = pre.get("prompt_eval_duration", 0)
    gen_tok = gen.get("eval_count", 0)
    gen_ns = gen.get("eval_duration", 0)
    if not pre_tok or not pre_ns or not gen_tok or not gen_ns:
        sys.exit(f"{tag}: response lacks timing fields: {list(pre)} {list(gen)}")
    return {
        "tag": tag, "model": model, "at": time.strftime("%m-%d %H:%M:%S"),
        "prefill_tok": pre_tok, "prefill_tok_s": pre_tok / (pre_ns / 1e9),
        "gen_tok": gen_tok, "gen_tok_s": gen_tok / (gen_ns / 1e9),
        "load_s": round(t1 - t0, 1), "gen_wall_s": round(t2 - t1, 1),
    }


def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    new = not os.path.exists(OUT)
    rows = []
    with open(OUT, "a", encoding="utf-8") as fh:
        if new:
            fh.write("tag\tmodel\tat\tprefill_tok\tprefill_tok_s\tgen_tok\tgen_tok_s\tload_s\tgen_wall_s\n")
        for rep in range(1, REPS + 1):
            for tag in ("mtp0", "best"):
                # Empty box per probe: the other tag must not stay resident.
                for other in TAGS:
                    if other != tag:
                        unload(TAGS[other])
                row = probe(tag)
                rows.append(row)
                fh.write("\t".join(str(row[k]) for k in (
                    "tag", "model", "at", "prefill_tok", "prefill_tok_s",
                    "gen_tok", "gen_tok_s", "load_s", "gen_wall_s")) + "\n")
                fh.flush()
                print(f"rep {rep} {tag}: prefill {row['prefill_tok_s']:.0f} tok/s, "
                      f"gen {row['gen_tok_s']:.1f} tok/s", flush=True)
    med = {}
    for tag in TAGS:
        sel = [r for r in rows if r["tag"] == tag]
        med[tag] = (statistics.median(r["prefill_tok_s"] for r in sel),
                    statistics.median(r["gen_tok_s"] for r in sel))
    (m_pre, m_gen) = med["mtp0"]
    (b_pre, b_gen) = med["best"]
    print(f"median mtp0: prefill {m_pre:.0f}, gen {m_gen:.1f}")
    print(f"median best: prefill {b_pre:.0f}, gen {b_gen:.1f}")
    keep_best = b_pre >= m_pre * 1.10 and b_gen >= m_gen * 0.95
    print("rule B6-3:", "-best stays the alias" if keep_best else "-mtp0 becomes the alias")


if __name__ == "__main__":
    main()