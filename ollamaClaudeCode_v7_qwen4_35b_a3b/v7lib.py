#!/usr/bin/env python3
"""v7lib.py -- the pure logic of round v7 (Qwen4-35B-A3B), kept out of the shell so it can be tested.

Shell use (each prints one line, exit 0 = yes):
  v7lib.py version-ok VERSION        exit 0 if VERSION >= 0.40.21
  v7lib.py tag CTX                    the baked tag name for a window
  v7lib.py create-body CTX            the JSON body for /api/create
  v7lib.py residency TAG [CTX] < ps   resident | spilled | capped | absent, then SIZE VRAM CTX;
                                      exit 0 only for resident, 3 on a bad read
  v7lib.py ladder                     the window ladder, largest first
  v7lib.py probe LO HI                the next window to try between a fit LO and a failure HI; exit 1 if done
  v7lib.py needle-words MAX            filler words for a needle at 90% of the window
  v7lib.py bench-ctx MAX < ladder.tsv the benchmark window: MAX minus the VRAM headroom, on the step grid
"""
import json
import re
import statistics
import sys

VERSION_MIN = (0, 40, 21)
SRC = "qwen4:35b-a3b-q4_K_M"
BENCH_CTX = 200000                      # the benchmark arm window, the same as round v6
LADDER = (1048576, 786432, 524288, 393216, 262144, 200000, 160000, 131072)
SAMPLER = {"temperature": 1.0, "top_p": 0.95, "top_k": 20, "min_p": 0, "presence_penalty": 0}
TIE_POINTS = 3.0
T5_MIN = 7
STEP = 32768                            # bisection resolution of the window search
HEADROOM = 0                            # VRAM kept free below MAX. 12-07: the webcam job (1.2 GB) was present in the ladder
FASTER = 0.75                           # "faster" = median session <= 75% of the other, no range overlap


def probe(lo, hi, step=STEP):
    """Next window between a fitting lo and a failing hi, on the step grid; None when hi - lo <= step."""
    if hi - lo <= step:
        return None
    mid = (lo + hi) // 2 // step * step
    return mid if lo < mid < hi else None


def bytes_per_token(rows):
    """Slope of model size over num_ctx, from the resident ladder rows (absent rows have no size).

    Spilled rows are left out: Ollama reports odd totals for them (12-04: 38.9 GB at 360448, 28 GB at 1M)."""
    pts = sorted({(int(r["num_ctx"]), int(r["size"])) for r in rows
                  if r.get("size") and int(r["size"]) > 0 and r.get("state", "resident") == "resident"})
    if len(pts) < 2:
        return None
    (c0, s0), (c1, s1) = pts[0], pts[-1]
    return (s1 - s0) / (c1 - c0) if c1 > c0 and s1 > s0 else None


def bench_ctx(max_ctx, rows, headroom=HEADROOM, step=STEP, floor=131072):
    """The benchmark window: max_ctx minus `headroom` bytes of window, rounded down to the step grid.

    Without a measurable slope (one loaded rung only), keep 2 steps of margin. Never below floor,
    and never above max_ctx."""
    if headroom <= 0:
        return max_ctx
    bpt = bytes_per_token(rows)
    cut = int(headroom / bpt) if bpt else 2 * step
    ctx = (max_ctx - cut) // step * step
    return max(min(ctx, max_ctx), min(floor, max_ctx))


TPW = 146968 / 80003   # Qwen4 tokens per needle word, measured 12-07 (needle-v2 at 80003 words); 12-04 assumed 1.5


def needle_words(max_ctx, frac=0.9, tpw=TPW):
    """Filler words for a needle at `frac` of the window. The 12-07 chain used max_ctx * 9 / 15 words,
    which is ~361k tokens at 1.84 tokens per word: past the window, HTTP 400 (finding 6)."""
    return int(max_ctx * frac / tpw)


def parse_version(v):
    m = re.match(r"\s*v?(\d+)\.(\d+)\.(\d+)", v or "")
    if not m:
        raise ValueError("not a version: %r" % v)
    return tuple(int(x) for x in m.groups())


def version_ok(v):
    return parse_version(v) >= VERSION_MIN


def tag(ctx):
    return "qwen4:35b-a3b-q4km-ctx%dk-agentic" % (ctx // 1000)


def create_body(ctx):
    return {"model": tag(ctx), "from": SRC, "parameters": dict(SAMPLER, num_ctx=ctx), "stream": False}


def residency(ps_text, name, want_ctx=None):
    """Return (state, size, size_vram, context_length). Raise ValueError on a bad read.

    state: resident (100% GPU), spilled (part in host RAM), capped (the server loaded a smaller
    window than asked: a silent cap must never pass as a fit) or absent (did not load)."""
    try:
        models = json.loads(ps_text)["models"]
    except (ValueError, KeyError, TypeError) as e:
        raise ValueError("bad /api/ps read") from e
    for m in models:
        if m.get("name") == name or m.get("model") == name:
            size, vram = int(m["size"]), int(m.get("size_vram", 0))
            ctx = int(m.get("context_length") or 0)
            if want_ctx and ctx and ctx < want_ctx:
                return "capped", size, vram, ctx
            return ("resident" if size == vram else "spilled"), size, vram, ctx
    return "absent", 0, 0, 0


def assess_chat(resp):
    """Smoke result of one /api/chat reply: tool names, thinking and content length."""
    msg = resp.get("message") or {}
    calls = msg.get("tool_calls") or []
    return {
        "tools": [c.get("function", {}).get("name") for c in calls],
        "args_ok": all(isinstance(c.get("function", {}).get("arguments"), dict) for c in calls) and bool(calls),
        "thinking_chars": len(msg.get("thinking") or ""),
        "content_chars": len(msg.get("content") or ""),
        "gen_tps": (resp["eval_count"] / resp["eval_duration"] * 1e9) if resp.get("eval_duration") else None,
    }


def run_totals(walls_by_run):
    """{run: {task: wall}} -> per-run session sums, only for runs with all three tasks."""
    return [sum(t.values()) for _, t in sorted(walls_by_run.items()) if len(t) == 3]


def faster(a, b):
    """True if the totals a are clearly faster than b: median <= 75% and no range overlap."""
    if not a or not b:
        return False
    return statistics.median(a) <= FASTER * statistics.median(b) and max(a) < min(b)


def t5_ok(t5):
    """T5 passes at a rate of at least T5_MIN/8. Compare the rate, not the count: 9/16 is a fail."""
    p = str(t5).split("/")
    if len(p) != 2 or not (p[0].isdigit() and p[1].isdigit()) or int(p[1]) == 0:
        return False
    return int(p[0]) * 8 >= T5_MIN * int(p[1])


def verdict(q4, q36, kat):
    """Apply the rule of README.md. Each argument: dict with correct, t5, n, totals; or None."""
    if not q4 or q4.get("correct") is None:
        return "Not enough data for a verdict yet.", []
    lines = []
    pre = "" if all(m and m.get("n", 0) >= 3 for m in (q4, q36, kat)) else "Preliminary (n<3). "
    if not t5_ok(q4.get("t5")):
        head = "Do not use Qwen4 here: it fails the tool-call gate (T5 %s, needs 7/8)." % q4.get("t5")
    elif kat and kat.get("correct") is not None:
        d = q4["correct"] - kat["correct"]
        if d > TIE_POINTS:
            head = "Qwen4 is the new default: %.1f correctness, %+.1f points over KAT." % (q4["correct"], d)
        elif d >= -TIE_POINTS:
            head = "Keep Qwen4 as an extra alias: it ties KAT (%+.1f points)." % d
        else:
            head = "Do not use Qwen4 here: it is %.1f points less correct than KAT." % -d
    else:
        head = "Qwen4 passes the gate; KAT has no score in this arm yet."
    if q36 and q36.get("correct") is not None:
        d = q4["correct"] - q36["correct"]
        word = "better than" if d > TIE_POINTS else ("the same as" if d >= -TIE_POINTS else "worse than")
        speed = ("clearly faster" if faster(q4.get("totals"), q36.get("totals")) else
                 "clearly slower" if faster(q36.get("totals"), q4.get("totals")) else "not clearly faster or slower")
        lines.append("vs Qwen3.6-35B: %s (%+.1f points), and %s." % (word, d, speed))
    return pre + head, lines


def main(argv, stdin=sys.stdin):
    if len(argv) < 2:
        print(__doc__.strip())
        return 2
    cmd, args = argv[1], argv[2:]
    if cmd == "version-ok":
        return 0 if version_ok(args[0]) else 1
    if cmd == "tag":
        print(tag(int(args[0])))
        return 0
    if cmd == "create-body":
        print(json.dumps(create_body(int(args[0]))))
        return 0
    if cmd == "ladder":
        print(" ".join(str(c) for c in LADDER))
        return 0
    if cmd == "bench-ctx":
        import csv
        print(bench_ctx(int(args[0]), list(csv.DictReader(stdin, delimiter="\t"))))
        return 0
    if cmd == "needle-words":
        print(needle_words(int(args[0])))
        return 0
    if cmd == "probe":
        p = probe(int(args[0]), int(args[1]))
        if p is None:
            return 1
        print(p)
        return 0
    if cmd == "residency":
        try:
            state, size, vram, ctx = residency(stdin.read(), args[0], int(args[1]) if len(args) > 1 else None)
        except ValueError:
            print("READ-FAILED")
            return 3
        print("%s %d %d %d" % (state, size, vram, ctx))
        return 0 if state == "resident" else 1
    print("unknown command: %s" % cmd)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
