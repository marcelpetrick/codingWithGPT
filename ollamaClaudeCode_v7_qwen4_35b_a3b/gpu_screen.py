#!/usr/bin/env python3
"""B6b of round v7b: does the two-card split cost speed? Per-tag knob main_gpu (Ollama: --split-mode none).

Tags from the MTP-off tag: main_gpu 0 and 1 at the full window 327680, and at 131072 and 65536.
A tag that is not 100% GPU with its full window is booked as 'nofit' (no speed row), never as a speed.
Compared against the split base tag measured in the same run (round-robin, 2 reps).
Rows go to results/gpu-screen.tsv."""
import json, sys, time, uuid, urllib.request
import speed_screen as s

BASE = s.BASE_TAG
VARIANTS = {"split-327k": (BASE, None, 327680)}
for ctx in (327680,):   # owner 12-09: window at least 300k, so no smaller windows
    for gpu in (0, 1):
        k = f"gpu{gpu}-{ctx // 1024}k"
        VARIANTS[k] = (f"{BASE}-g{gpu}-c{ctx // 1024}k", {"main_gpu": gpu, "num_ctx": ctx}, ctx)
OUT = "results/gpu-screen.tsv"


def main(reps):
    for tag, params, _ in VARIANTS.values():
        s.ensure_tag(tag, params)
    nofit = set()
    with open(OUT, "a") as f:
        if f.tell() == 0:
            f.write("date\tvariant\tmodel\trep\tprompt\tprompt_tok\tprefill_tps\teval_tok\tgen_tps\tsize_gb\tsize_vram_gb\tstatus\n")
        for rep in range(1, reps + 1):
            for k, (tag, _, ctx) in VARIANTS.items():
                if k in nofit:
                    continue
                s.chat(tag, "hi", 8)
                ps = json.load(urllib.request.urlopen(s.HOST + "/api/ps", timeout=30))
                m = next((x for x in ps.get("models", []) if tag in (x.get("name"), x.get("model"))), {})
                size, vram = m.get("size", 0) / 1e9, m.get("size_vram", 0) / 1e9
                if not s.resident(ps, tag, ctx):
                    nofit.add(k)
                    row = [time.strftime("%m-%d %H:%M"), k, tag, rep, "-", "-", "-", "-", "-", round(size, 2), round(vram, 2),
                           f"nofit ctx={m.get('context_length')}"]
                    f.write("\t".join(map(str, row)) + "\n"); f.flush(); print(*row, flush=True)
                    s.post("/api/generate", {"model": tag, "keep_alive": 0}, 120)
                    continue
                jobs = [("pre16k", s.filler(9000, uuid.uuid4().hex), 64)] + [(n, p, 1500) for n, p in s.GEN_PROMPTS.items()]
                for name, prompt, npred in jobs:
                    d = s.chat(tag, prompt, npred)
                    pre = d["prompt_eval_count"] / d["prompt_eval_duration"] * 1e9
                    gen = d["eval_count"] / d["eval_duration"] * 1e9
                    row = [time.strftime("%m-%d %H:%M"), k, tag, rep, name, d["prompt_eval_count"], round(pre, 1),
                           d["eval_count"], round(gen, 1), round(size, 2), round(vram, 2), "ok"]
                    f.write("\t".join(map(str, row)) + "\n"); f.flush(); print(*row, flush=True)
                s.post("/api/generate", {"model": tag, "keep_alive": 0}, 120)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 2)
