#!/usr/bin/env python3
"""make_report.py -- generate report.html for round v7 (Qwen4-35B-A3B) from the result files.

Never edit the HTML. It reuses refresh-compare.py (round 11-02) for validity and scoring, so the
report and the rule cannot disagree. The verdict comes from v7lib.verdict (the rule in README.md).
Inputs: ../ollamaClaudeCode_v4_tielCoder/results (arm ARM, tokrate.tsv, overflow.tsv),
results/ladder.tsv, results/profile.json, results/bench_tag, published.json.

Usage: python3 make_report.py            -> report.html
"""
import csv
import html
import importlib.util
import json
import re
import statistics
from datetime import datetime
from pathlib import Path

import v7lib

HERE = Path(__file__).resolve().parent
V4 = HERE.parent / "ollamaClaudeCode_v4_tielCoder"
ARM = "q4w1207"   # 12-07: arm q4w1204 was deleted at 11:27 (results/lost-q4w1204); measured again
spec = importlib.util.spec_from_file_location("rc", V4 / "refresh-compare.py")
rc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rc)


def bench_tag(res=HERE / "results"):
    f = res / "bench_tag"
    return f.read_text().strip() if f.exists() else v7lib.tag(v7lib.BENCH_CTX)


Q4 = bench_tag()
Q36 = "qwen3.6:35b-a3b-q4_K_M-agentic"
KAT = "kat-coder-v2.5:q5km-ctx256k-agentic"
TASKS = [("hard", "Python"), ("qtcpp", "Qt/C++"), ("gitlab", "GitLab"), ("summary", "Summary")]

MODELS = [  # tag, arm, short name, role, (i) text (max five sentences)
    (Q4, ARM, "Qwen4-35B-A3B", "subject",
     "Qwen4-35B-A3B from Ollama's own tag, Q4_K_M, released 2026-12-03. "
     "A mixture-of-experts model: 35B weights, 3B active, plus a 20B n-gram embedding table. "
     "30 of its 40 layers are linear attention, so its KV cache is small. "
     "It runs with the card's thinking sampler and presence_penalty 0, thinking on as Claude Code asks."),
    (Q36, ARM, "Qwen3.6-35B-A3B", "control",
     "Qwen3.6-35B-A3B, Q4_K_M, the control of every round since v1. "
     "Qwen4's direct predecessor of the same size, so it answers the owner's question. "
     "Re-measured in this arm on the new Ollama version."),
    (KAT, ARM, "KAT-Coder-V2.5", "champion",
     "Kwaipilot KAT-Coder-V2.5-Dev, a Qwen3.6-35B-A3B fine-tune, Q5_K_M. "
     "The default alias claude-ol-kat since 2026-10-19. "
     "Re-measured in this arm on the new Ollama version."),
]
COLORS = {Q4: "--s1", Q36: "--s2", KAT: "--s3"}
COL_INFO = {
    "correct": "The rule of round 11-02: the mean, over four tasks, of the median share of checks passed. "
               "A model needs n>=2 per task and T5>=7/8 to be ranked. Within 3 points, the shorter session wins.",
    "Python": "Fix a three-module ledger bug with Claude Code. 18 hidden tests score the result.",
    "Qt/C++": "A Qt 6 list model with signals, object lifetime, CMake and ctest. 14 hidden tests.",
    "GitLab": "Apply meeting notes with glab, including reversed decisions and tickets that must stay untouched. 15 checks of the final state.",
    "Summary": "Summarize a log of about 150k tokens. 12 facts and 4 corrections are checked; above 600 words scores 0.",
    "T5": "Nested-schema tool calls, 8 trials. Below 7/8 the model is not ranked.",
    "n": "The smallest number of valid runs over the tasks. 3 is final, 2 is preliminary.",
    "session": "The sum of the median wall times of the three session tasks. A session stops at 600 s and keeps its score.",
    "calls": "Median number of tool calls over all valid sessions.",
    "gen": "Generation speed at about 150k tokens of context (summary probe, median).",
    "prefill": "Cold prefill speed of the 150k-token prompt.",
}


def tsv_rows(arm):
    f = V4 / "results" / f"cc-session-{arm}.tsv"
    if not f.exists():
        return []
    with f.open() as fh:
        return list(csv.DictReader(fh, delimiter="\t"))


def read_tsv(path):
    if not path.exists():
        return []
    with path.open() as fh:
        return list(csv.DictReader(fh, delimiter="\t"))


def collect():
    out = []
    cache = {}
    for tag, arm, name, role, info in MODELS:
        if arm not in cache:
            cache[arm] = rc.summarize(arm)
        e = cache[arm].get(tag)
        if not e:
            continue
        rows = [r for r in tsv_rows(arm) if r["model"] == tag and r["thinking"] == "on"
                and rc.void_reason(r, tag, r["fixture"], int(r["run"]), arm) is None]
        last = {}
        for r in rows:
            last[(r["fixture"], int(r["run"]))] = r
        calls = [int(r["calls"]) for r in last.values() if r["calls"].isdigit()]
        runs = {fx: [] for fx, _ in TASKS}
        by_run = {}
        for (fx, run), r in sorted(last.items(), key=lambda kv: kv[0][1]):
            w = rc.num(r["wall_s"])
            runs[fx].append({"run": run, "score": r["hidden"], "wall": w,
                             "calls": r["calls"], "timeout": "timeout" in r.get("note", "")})
            if w is not None:
                by_run.setdefault(run, {})[fx] = w
        for (t, run), r in sorted(rc.summary_rows(arm).items()):
            if t == tag and not r["void"]:
                runs["summary"].append({"run": run, "score": r["score"], "wall": rc.num(r["wall_s"]),
                                        "words": r["words"]})
        med = {fx: (100 * statistics.median(v) if v else None) for fx, v in e["tasks"].items()}
        wall = {fx: (statistics.median(v) if v else None) for fx, v in e["walls"].items()}
        sp = e["speed"]
        gen = [rc.num(r["gen_tps"]) for r in sp.values() if rc.num(r["gen_tps"])]
        out.append({
            "tag": tag, "name": name, "role": role, "info": info, "color": COLORS[tag], "arm": arm,
            "correct": e["correct"], "med": med, "wall": wall, "session": e["session_s"], "t5": e["t5"],
            "n": e["n"], "ranked": e["ranked"], "calls": statistics.median(calls) if calls else None,
            "totals": v7lib.run_totals(by_run),
            "gen": statistics.median(gen) if gen else None,
            "prefill": rc.num(sp.get("cold", {}).get("prefill_tps")), "runs": runs, "void": e["void"],
        })
    return out


def current_verdict(res=HERE / "results", v4res=V4 / "results"):
    """The v7b verdict for the top of the page, computed from the result files and the owner's decisions."""
    f = followup_data(res, v4res)
    alias, decided = owner_alias(res)
    def med(arm, who, task):
        for r in f["arms"].get(arm, []):
            if r["model"].startswith(who) and r["task"] == task:
                return r["hidden checks (median)"], r["session s (median)"]
        return "-", "-"
    new = ["%s %s" % (t, "/".join(med("q4x1207", w, t)[0] for w in ("Qwen4", "Qwen3.6", "KAT"))) for t in ("lvgl", "shell", "qml")]
    sp = {r["setting"]: r for r in f["speed"]}
    pre = lambda k: float(sp[k]["prefill tok/s (median)"]) if k in sp and sp[k]["prefill tok/s (median)"] != "-" else None
    gain = "%+.0f%%" % (100 * (pre("nb1024") / pre("base") - 1)) if pre("nb1024") and pre("base") else "?"
    b7 = ", ".join("%s %s" % (r["task"], r["hidden checks (median)"]) for r in f["arms"].get("q4b1209", []))
    t5 = {r["model"]: r for r in f["t5"]}
    on = next((r["T5 thinking on (side run)"] for m, r in t5.items() if m.startswith("Qwen4") and r["T5 thinking on (side run)"] != "-"), "-")
    head = "Use claude-ol-qwen4 (%s) when correctness matters most; KAT stays the default for speed." % (alias or "undecided")
    wall = lambda who: sum(float(r["session s (median)"]) for r in f["arms"].get("q4x1207", []) if r["model"].startswith(who) and r["session s (median)"] != "-")
    ratio = "%.1fx KAT's and %.1fx the control's" % (wall("Qwen4") / wall("KAT"), wall("Qwen4") / wall("Qwen3.6")) if wall("KAT") and wall("Qwen3.6") else "?"
    sh = lambda arm: pct(next((r["hidden checks (median)"] for r in f["arms"].get(arm, []) if r["task"] == "shell" and r["model"].startswith("Qwen4")), "-"))
    gap = "%.0f points" % (sh("q4x1207") - sh("q4b1209")) if sh("q4x1207") is not None and sh("q4b1209") is not None else "?"
    nshell = [r for r in f["arms"].get("q4n1207", []) if r["task"] == "shell"]
    noff = next((r["T5 thinking off (booked gate; all runs)"] for r in f["t5"] if r["model"] == "Qwen4, thinking off"), "-")
    lines = [
        "Correctness: Qwen4 is the most correct model on the box. New tasks, hidden checks Qwen4/Qwen3.6/KAT: %s." % "; ".join(new),
        "Speed: MTP off and num_batch 1024 (prefill %s, generation about %s tok/s). On the three new tasks Qwen4 takes %s summed median session time, because it thinks long." % (gain, sp.get("nb1024", {}).get("gen tok/s (median)", "?"), ratio),
        "Best tag quality (arm q4b1209, n=3): %s. Shell is %s under the MTP-off tag; the owner accepted the tag (%s)." % (b7, gap, decided or "not yet"),
        "Tool calls: with thinking on (how Claude Code runs it) T5 is %s, and the P5 leak scan found no lost tool call in the 36 thinking-on v7b sessions (ROUND_2026-12-07b.md). The v7 gate runs T5 with thinking off; there Qwen4 fails (below)." % on,
        "Thinking off is not usable: T5 %s, shell %s." % (noff, " ".join(r["verdicts"] for r in nshell) or "-"),
    ]
    return head, lines


def verdict(ms):
    by = {m["tag"]: m for m in ms}
    v, lines = v7lib.verdict(by.get(Q4), by.get(Q36), by.get(KAT))
    for m in ms:
        if m["correct"] is not None:
            lines.append("%s: %.1f correctness, sessions %s s, T5 %s, n=%d." % (
                m["name"], m["correct"], fmt(m["session"]), m["t5"], m["n"]))
        for why in m["void"]:
            lines.append("%s void run (not counted): %s" % (m["name"], why))
    return v, lines


def si(x, d=0):
    """A number with an SI prefix (owner, 12-07): 327680 -> 328k, 2046.6 -> 2.05k, 1048576 -> 1.05M.

    Below 1000 the number keeps d decimals. From 1000 up it keeps three significant digits."""
    for div, p in ((1e9, "G"), (1e6, "M"), (1e3, "k")):
        if abs(x) >= div * 0.9995:   # 999999 rounds up to 1.00M, not to 1000k
            v = x / div
            return "%.*f%s" % (2 if abs(v) < 10 else 1 if abs(v) < 100 else 0, v, p)
    return "%.*f" % (d, x)


NUM_CELL = re.compile(r"^(-?\d+(?:\.\d+)?)((?: ?(?:GB|s|tok/s|%))?)$")


def si_cell(v):
    """A table cell that is only a number (with an optional unit) gets an SI prefix; other text stays."""
    m = NUM_CELL.match(str(v).strip())
    if not m or abs(float(m.group(1))) < 1000:
        return str(v)
    return si(float(m.group(1))) + m.group(2)


def fmt(x, d=0):
    return "-" if x is None else si(x, d)


def profile_data(res=HERE / "results", v4res=V4 / "results"):
    """The profile section: window ladder, smoke, speed, overflow. Rows only from this round."""
    ladder = read_tsv(res / "ladder.tsv")
    ollama = ladder[0]["ollama"] if ladder else None
    smoke = json.loads((res / "profile.json").read_text()) if (res / "profile.json").exists() else {}
    tok = [r for r in read_tsv(v4res / "tokrate.tsv")
           if ollama and r["ollama"] == ollama and (r["model"].startswith("qwen4:") or r["model"] == Q36)]
    over = [r for r in read_tsv(v4res / "overflow.tsv") if r["model"].startswith("qwen4:")]
    ours = {Q4, Q36, KAT}
    t5 = {}   # gate-rerun.tsv has no header: model, gate, score, label. The last row per model wins
    if (v4res / "gate-rerun.tsv").exists():
        for line in (v4res / "gate-rerun.tsv").read_text().splitlines():
            f = line.split("\t")
            if len(f) >= 4 and f[0] in ours and f[1] == "T5":
                t5[f[0]] = {"model": f[0], "T5": f[2], "label": f[3]}
    probe = [r for r in read_tsv(v4res / ("summary-%s.tsv" % ARM)) if r["model"] in ours]
    needle = []
    if (v4res / "needle-v2.raw.jsonl").exists():
        for line in (v4res / "needle-v2.raw.jsonl").read_text().splitlines():
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if d.get("model", "").startswith("qwen4:") and "prompt_eval_count" in d:
                needle.append({"model": d["model"], "prompt_tok": d["prompt_eval_count"],
                               "answer": d.get("message", {}).get("content", "")[:60], "done": d.get("done_reason")})
    return {"ollama": ollama, "ladder": ladder, "smoke": smoke, "tokrate": tok, "overflow": over,
            "t5": [t5[m] for m in (Q4, Q36, KAT) if m in t5], "probe": probe, "needle": needle}


def gpu_shared(tok, model=None, limit=0.10):
    """Rule 5: the control's generation speed before (step 4) and after (step 6) the benchmark.

    tokrate.sh writes one row per prompt size, so the first half of the control rows is "before"
    and the second half "after". Returns (before, after, shared) or None without both runs."""
    rows = [rc.num(r["gen_tps"]) for r in tok if r["model"] == (model or Q36) and rc.num(r["gen_tps"])]
    if len(rows) < 2 or len(rows) % 2:
        return None
    half = len(rows) // 2
    before, after = statistics.median(rows[:half]), statistics.median(rows[half:])
    return before, after, after < (1 - limit) * before


def table_html(rows, cols):
    if not rows:
        return "<p class=\"hint\">No data yet.</p>"
    h = "<table class=\"plain\"><thead><tr>" + "".join("<th>%s</th>" % html.escape(c) for c in cols) + "</tr></thead><tbody>"
    for r in rows:
        h += "<tr>" + "".join("<td>%s</td>" % html.escape(si_cell(r.get(c, ""))) for c in cols) + "</tr>"
    return h + "</tbody></table>"


def profile_html(p):
    smoke = [dict(tag=t, **{k: v for k, v in r.items()}) for t, r in sorted(p["smoke"].items())]
    for r in smoke:
        r["size"] = "%.1f GB" % (r["size"] / 1e9)
        r["size_vram"] = "%.1f GB" % (r["size_vram"] / 1e9)
        r["gen_tps"] = fmt(r.get("gen_tps"), 1)
        r["tools"] = ",".join(t or "?" for t in r.get("tools", [])) or "none"
    ladder = [dict(r, size="%.1f GB" % (int(r["size"] or 0) / 1e9), size_vram="%.1f GB" % (int(r["size_vram"] or 0) / 1e9))
              for r in p["ladder"]]
    g = gpu_shared(p["tokrate"])
    shared = ("<p class=\"hint\">Control speed before / after the benchmark: %.1f / %.1f tok/s. %s</p>" % (
        g[0], g[1], "<b>GPU shared</b>: speed numbers of this round are lower than on an idle GPU (rule 5)."
        if g[2] else "No drop above 10%: the speed numbers stand.") if g else
        "<p class=\"hint\">Control speed before / after the benchmark: not both measured yet.</p>")
    return (
        shared +
        "<h3>Window ladder (in test order; the largest window at 100% GPU is MAX)</h3>" +
        table_html(ladder, ["num_ctx", "state", "size", "size_vram", "context_length"]) +
        "<h3>Smoke: one tool call with thinking on</h3>" +
        table_html(smoke, ["tag", "residency", "size", "size_vram", "context_length", "tools", "args_ok", "thinking_chars", "gen_tps"]) +
        "<h3>Throughput (tokrate.sh, Ollama's own counters)</h3>" +
        table_html(p["tokrate"], ["model", "prompt_tok", "prefill_tps", "gen_tps", "load_s"]) +
        "<h3>Prompt past num_ctx (overflow-probe.py)</h3>" +
        table_html(p["overflow"], ["model", "num_ctx", "sent_tok_est", "regime", "prompt_eval"]) +
        "<h3>Needle in the window (needle-v2.sh; the expected answer is CRIMSON-PANGOLIN-4471)</h3>" +
        table_html(p.get("needle", []), ["model", "prompt_tok", "answer", "done"]) +
        "<h3>T5 tool-call test, 8 tries (ranked only at 7/8 or better)</h3>" +
        table_html(p.get("t5", []), ["model", "T5", "label"]) +
        "<h3>Summary probe (one ~150k-token summary: cold, repeat, extend)</h3>" +
        table_html(p.get("probe", []), ["model", "phase", "score", "prompt_tok", "prefill_s", "gen_tps", "wall_s", "void"]))


def published_html(path=HERE / "published.json"):
    if not path.exists():
        return "<p class=\"hint\">No data yet.</p>"
    d = json.loads(path.read_text())
    rows = [{"benchmark": r[0], "Qwen4-35B-A3B": r[1], "Qwen3.6-35B-A3B": r[2], "source": r[3]} for r in d["rows"]]
    return ("<p class=\"hint\">%s</p>" % html.escape(d["note"]) +
            table_html(rows, ["benchmark", "Qwen4-35B-A3B", "Qwen3.6-35B-A3B", "source"]))


SHORT = {"qwen4": "Qwen4", "qwen3.6": "Qwen3.6 (control)", "kat-coder": "KAT"}


def short(tag):
    base = next((v for k, v in SHORT.items() if tag.startswith(k)), tag)
    for suffix, label in (("-mtp0", ", MTP off"), ("-nothink", ", thinking off"), ("-agentic", ", MTP depth 4 (shipped)"), ("-best", ", MTP off + num_batch 1024 (B7)")):
        if tag.endswith(suffix) and tag.startswith("qwen4"):
            return base + label
    return base


def followup_data(res=HERE / "results", v4res=V4 / "results"):
    """Round v7b (ROUND_2026-12-07b.md): MTP screen, T5 with thinking on, new tasks, thinking off."""
    out = {"mtp": [], "t5": [], "arms": {}}
    by = {}
    for r in read_tsv(res / "mtp-screen.tsv"):
        by.setdefault(int(r["depth"]), []).append(float(r["gen_tps"]))
    for d in sorted(by):
        v = by[d]
        out["mtp"].append({"MTP depth": "%d%s" % (d, " (shipped)" if d == 4 else " (off)" if d == 0 else ""),
                           "runs": len(v), "median tok/s": "%.1f" % statistics.median(v),
                           "range tok/s": "%.1f–%.1f" % (min(v), max(v))})
    def last(path):
        """All T5 runs per tag, oldest first: gate-rerun.tsv has no arm column, so a "last row" hides runs."""
        d = {}
        if path.exists():
            for line in path.read_text().splitlines():
                f = line.split("\t")
                if len(f) >= 3 and f[1] == "T5":
                    d.setdefault(f[0], []).append(f[2])
        return {t: ", ".join(v) for t, v in d.items()}
    off, on = last(v4res / "gate-rerun.tsv"), last(v4res / "gate-rerun-thinkon.tsv")
    tags = list(on) + [t for t in off if t.startswith("qwen4") and t not in on]
    for t in tags:
        out["t5"].append({"model": short(t), "T5 thinking off (booked gate; all runs)": off.get(t, "-"), "T5 thinking on (side run)": on.get(t, "-")})
    out["void"] = []
    for arm in ("q4x1207", "q4n1207", "q4b1209"):
        runs, void = session_runs(arm, v4res)
        out["arms"][arm] = arm_table(runs)
        out["void"] += ["%s: %s" % (arm, v) for v in void]
    out["speed"] = speed_table(res / "speed-screen.tsv", "knob")
    out["best"] = speed_table(res / "best-screen.tsv", "knob")
    out["gpu"] = speed_table(res / "gpu-screen.tsv", "variant")
    return out



def arm_table(runs):
    """One row per (tag, task) from session_runs()."""
    table = []
    for (m, fx), rs in sorted(runs.items()):
        score = [frac(x["score"]) for x in rs if frac(x["score"]) is not None]
        walls = [x["wall"] for x in rs if x["wall"] is not None]
        table.append({"model": short(m), "task": fx, "runs": len(rs),
                      "hidden checks (median)": "%.0f%%" % (100 * statistics.median(score)) if score else "-",
                      "verdicts": " ".join(x["verdict"] for x in rs),
                      "session s (median)": "%.0f" % statistics.median(walls) if walls else "-"})
    return table


def speed_table(path, key):
    """Median prefill (long prompts) and generation tok/s per knob; a knob that did not load is "does not fit"."""
    rows, out = read_tsv(path), []
    for k in dict.fromkeys(r[key] for r in rows):
        rs = [r for r in rows if r[key] == k]
        ok = [r for r in rs if r.get("prompt", "-") not in ("-", "nofit") and r.get("status", "ok") == "ok"]
        pre = [float(r["prefill_tps"]) for r in ok if r["prompt"].startswith("pre")]
        gen = [float(r["gen_tps"]) for r in ok if not r["prompt"].startswith("pre")]
        out.append({"setting": k, "tag": short(rs[0]["model"]),
                    "fits at 327680": "yes" if ok else "no (does not fit)",
                    "prefill tok/s (median)": "%.0f" % statistics.median(pre) if pre else "-",
                    "gen tok/s (median)": "%.1f" % statistics.median(gen) if gen else "-",
                    "rows": len(ok)})
    return out


def followup_html(f):
    h = "<p class=\"hint\">Living document: <code>ROUND_2026-12-07b.md</code>. Rows from a slow box (12-09 14:29–14:34) are kept aside in <code>*.slow-*.tsv</code> and not shown.</p>"
    h += "<h3>MTP draft depth (speculative decoding), Qwen4 generation speed</h3>" + table_html(f["mtp"], ["MTP depth", "runs", "median tok/s", "range tok/s"])
    h += "<h3>T5 tool-call gate, thinking off vs on (8 runs each)</h3>" + table_html(f["t5"], ["model", "T5 thinking off (booked gate; all runs)", "T5 thinking on (side run)"])
    cols = ["model", "task", "runs", "hidden checks (median)", "verdicts", "session s (median)"]
    h += "<h3>New tasks: LVGL, shell, Qt/QML (arm q4x1207; Qwen4 with MTP off)</h3>" + table_html(f["arms"]["q4x1207"], cols)
    h += "<h3>Qwen4 thinking off, all six tasks (arm q4n1207)</h3>" + table_html(f["arms"]["q4n1207"], cols)
    sc = ["setting", "tag", "fits at 327680", "prefill tok/s (median)", "gen tok/s (median)", "rows"]
    h += "<h3>B6 speed screen: per-tag knobs (2 reps)</h3>" + table_html(f["speed"], sc)
    h += "<h3>B6b: one GPU card or both</h3>" + table_html(f["gpu"], sc)
    h += "<h3>B7: the best tag vs the MTP-off tag</h3>" + table_html(f["best"], sc)
    h += "<h3>B7 quality: the best tag, thinking on (arm q4b1209)</h3>" + table_html(f["arms"]["q4b1209"], cols)
    return h


def rust_data(res=HERE / "results", v4res=V4 / "results", plan=HERE / "plan.md"):
    """Round v7c (plan.md): step 0 alias speed (rule B6-3) and arm rs1209 (Rust tasks)."""
    out = {"speed": [], "alias": "-", "alias_tag": None, "arm": [], "state": "-"}
    rows = read_tsv(res / "speed-alias-rs1209.tsv")
    med = {}
    for t in dict.fromkeys(r["tag"] for r in rows):
        rs = [r for r in rows if r["tag"] == t]
        pre = [float(r["prefill_tok_s"]) for r in rs]
        gen = [float(r["gen_tok_s"]) for r in rs]
        med[t] = statistics.median(pre)
        out["speed"].append({"tag": short(rs[0]["model"]), "runs": len(rs),
                             "prefill tok/s (median)": "%.0f" % med[t],
                             "prefill range": "%.0f–%.0f" % (min(pre), max(pre)),
                             "gen tok/s (median)": "%.1f" % statistics.median(gen)})
    if "best" in med and "mtp0" in med:
        gain = 100 * (med["best"] / med["mtp0"] - 1)
        keep = gain >= 10
        out["alias_tag"] = next(r["model"] for r in rows if r["tag"] == ("best" if keep else "mtp0"))
        out["alias"] = "-best prefill %+.1f%% over -mtp0 (n=%d each). Rule B6-3 needs +10%%: %s." % (
            gain, min(sum(1 for r in rows if r["tag"] == t) for t in ("best", "mtp0")),
            "-best stays the alias" if keep else "per the rule -mtp0 becomes the alias (owner decides)")
    out["runs"], out["void"] = session_runs("rs1209", v4res)
    out["arm"] = arm_table(out["runs"])
    if plan.exists():
        m = re.search(r"^State \(([^)]*)\):\s*(.+)$", plan.read_text(), re.M)
        if m:
            out["state"] = "%s: %s" % (m.group(1), re.sub(r"\*\*|`", "", m.group(2)))
    return out


def rust_html(r):
    h = "<p class=\"hint\">Living document: <code>plan.md</code>. Tasks: <code>rsexpr</code> (parser, checked arithmetic), <code>rspool</code> (thread pool), <code>rsini</code> (zero-copy INI). Each has 14 hidden checks.</p>"
    h += "<p><b>State</b> %s</p>" % html.escape(r["state"])
    h += "<h3>Step 0: alias speed, -best vs -mtp0 (empty box, alternating)</h3>" + table_html(r["speed"], ["tag", "runs", "prefill tok/s (median)", "prefill range", "gen tok/s (median)"])
    h += "<p>%s</p>" % html.escape(r["alias"])
    cols = ["model", "task", "runs", "hidden checks (median)", "verdicts", "session s (median)"]
    h += "<h3>Arm rs1209: Rust tasks, thinking on, n=3</h3>"
    h += table_html(r["arm"], cols) if r["arm"] else "<p class=\"hint\">No session booked yet. The arm waits for a free box.</p>"
    return h


NEW_TASKS = [("lvgl", "LVGL", "An LVGL widget task in C with visible failing tests. 14 hidden checks score the result."),
             ("shell", "Shell", "A shell-scripting task with visible failing tests. 14 hidden checks score the result."),
             ("qml", "Qt/QML", "A Qt/QML task with visible failing tests. 14 hidden checks score the result.")]
RUST_TASKS = [("rsexpr", "Rust: parser", "An i64 expression evaluator with checked arithmetic. 14 hidden checks (design)."),
              ("rspool", "Rust: thread pool", "A fixed-size thread pool with a bounded queue and shutdown. 14 hidden checks (design)."),
              ("rsini", "Rust: zero-copy INI", "An INI parser that borrows from its input. 14 hidden checks (design).")]
WHO = [("Qwen4", "qwen4:"), ("Qwen3.6", Q36), ("KAT", KAT)]   # column, tag (or tag prefix for Qwen4)
ALIASES = {"claude-ol-kat": KAT, "claude-ol-qwen4": None}       # None: the tag comes from owner-decisions.json
BETTER = 3.0   # rule v7c 4 / 11-02: "better" = more than 3 points higher; within 3 points is a tie


def pct(s):
    return float(s.rstrip("%")) if s not in ("-", "", None) else None


def frac(score):
    """'13/14' -> 0.9286; anything else -> None."""
    try:
        a, b = str(score).split("/")
        return int(a) / int(b)
    except (ValueError, ZeroDivisionError):
        return None


def who_of(tag):
    return next((w for w, t in WHO if tag == t or (t.endswith(":") and tag.startswith(t))), None)


def owner_alias(res=HERE / "results"):
    """The newest owner decision with an alias tag (keys are dates), or None."""
    f = res / "owner-decisions.json"
    dec = json.loads(f.read_text()) if f.exists() else {}
    for k in sorted(dec, reverse=True):
        if "alias_tag" in dec[k]:
            return dec[k]["alias_tag"], k
    return None, None


def session_runs(arm, v4res=V4 / "results"):
    """Valid sessions of an arm, as collect() counts them: thinking on, the last row per run, void runs left out.

    Returns ({(tag, fixture): [run, ...]}, [void reason, ...])."""
    last = {}
    for r in read_tsv(v4res / ("cc-session-%s.tsv" % arm)):
        if r.get("thinking") == "on" and r.get("run", "").isdigit():
            last[(r["model"], r["fixture"], int(r["run"]))] = r
    out, void = {}, []
    for (tag, fx, run), r in sorted(last.items()):
        why = rc.void_reason(r, tag, fx, run, arm, v4res)
        if why:
            void.append("%s %s r%d: %s" % (short(tag), fx, run, why))
            continue
        out.setdefault((tag, fx), []).append({"run": run, "score": r["hidden"], "wall": rc.num(r["wall_s"]),
                                              "verdict": r["verdict"], "timeout": "timeout" in r.get("note", "")})
    return out, void


def run_text(runs):
    return "; ".join("r%s %s%s%s%s" % (x["run"], x.get("verdict", "") + " " if x.get("verdict") else "", x["score"],
                                       " %.0f s" % x["wall"] if x.get("wall") is not None else "",
                                       " (timeout)" if x.get("timeout") else "") for x in runs)


def cell(tag, arm, runs, summary=False):
    sc = [frac(x["score"]) for x in runs if frac(x["score"]) is not None]
    walls = [x["wall"] for x in runs if x.get("wall") is not None]
    return {"tag": tag, "arm": arm, "runs": runs, "n": len(sc),
            "score": 100 * statistics.median(sc) if sc else None, "lo": 100 * min(sc) if sc else None,
            "hi": 100 * max(sc) if sc else None,
            "wall": None if summary or not walls else statistics.median(walls)}


def winner(cells):
    """cells: {who: cell}. Returns (leaders, label). A lead of 3 points or less is a tie (pre-set rule).

    A single leader whose worst run is not above the runner-up's best run gets "(ranges overlap)"."""
    sc = {w: c for w, c in cells.items() if c and c["score"] is not None}
    if len(sc) < 2:
        return [], "no data yet"
    top = max(c["score"] for c in sc.values())
    lead = [w for w, c in sc.items() if top - c["score"] <= BETTER]
    if len(lead) == 1:
        rest = max((c["hi"] for w, c in sc.items() if w != lead[0] and c["hi"] is not None), default=None)
        over = rest is not None and sc[lead[0]]["lo"] is not None and sc[lead[0]]["lo"] <= rest
        return lead, "%s wins%s" % (lead[0], " (ranges overlap)" if over else "")
    walls = {w: sc[w]["wall"] for w in lead if sc[w]["wall"] is not None}
    fast = min(walls, key=walls.get) if walls else None
    return lead, "tie" + (" (%s faster)" % fast if fast else "")


def compare(rows, a, b):
    """Tasks where a is better than b by more than BETTER points, and the reverse."""
    both = [x for x in rows if x["cells"].get(a) and x["cells"].get(b)]
    return ([x["label"] for x in both if x["cells"][a]["score"] - x["cells"][b]["score"] > BETTER],
            [x["label"] for x in both if x["cells"][b]["score"] - x["cells"][a]["score"] > BETTER])


def mtp_gain(mtp):
    """Generation speed gain of MTP off (depth 0) over the shipped depth 4, from the MTP screen."""
    by = {x["MTP depth"].split()[0]: float(x["median tok/s"]) for x in mtp}
    return 100 * (by["0"] / by["4"] - 1) if "0" in by and "4" in by else None


def t5_runs(path, tag):
    """All T5 results of one tag in a gate file (no header: model, gate, score, label)."""
    if not path.exists():
        return []
    return [f[2] for f in (line.split("\t") for line in path.read_text().splitlines()) if len(f) >= 3 and f[0] == tag and f[1] == "T5"]


def deploy_data(ms, f, r, res=HERE / "results", v4res=V4 / "results"):
    """The top of the page: what to deploy, and where each model wins. Every number comes from the result files."""
    alias, decided = owner_alias(res)
    rule = r.get("alias_tag")
    by = {m["tag"]: m for m in ms}
    arms = {a: session_runs(a, v4res)[0] for a in ("q4x1207", "q4b1209", "q4n1207")}
    rows = []
    def pick(fx, arm_list, summary=False):
        """Per column the best evidence: for Qwen4 the deployed tag first, then the earlier tag."""
        cells = {}
        for w, t in WHO:
            found = []
            for name, arm in arm_list:
                for (tag, x), runs in arm.items():
                    if x == fx and who_of(tag) == w:
                        found.append(cell(tag, name, runs, summary))
            if found:
                found.sort(key=lambda c: c["tag"] != alias)   # stable: the deployed tag first, else arm order
                cells[w] = found[0]
        return cells
    v7 = (ARM, {(m["tag"], fx): runs for m in ms for fx, runs in m["runs"].items()})
    best, new = ("q4b1209", arms["q4b1209"]), ("q4x1207", arms["q4x1207"])
    for key, label in TASKS:
        rows.append({"key": key, "label": label, "info": COL_INFO.get(label, ""),
                     "cells": pick(key, [best, v7] if key != "summary" else [v7], key == "summary")})
    for key, label, info in NEW_TASKS:
        rows.append({"key": key, "label": label, "info": info, "cells": pick(key, [best, new])})
    for key, label, info in RUST_TASKS:
        rows.append({"key": key, "label": label, "info": info, "cells": pick(key, [("rs1209", r["runs"])])})
    for row in rows:
        row["lead"], row["result"] = winner(row["cells"])
    scored = [x for x in rows if x["lead"]]
    wins = {w: sum(1 for x in scored if x["lead"] == [w]) for w, _ in WHO}
    ties = sum(1 for x in scored if len(x["lead"]) > 1)
    timed = [x for x in scored if all(x["cells"].get(w) and x["cells"][w]["wall"] is not None for w, _ in WHO)]
    tot = {w: sum(x["cells"][w]["wall"] for x in timed) for w, _ in WHO}
    q4tags = sorted({x["cells"]["Qwen4"]["tag"] for x in scored if x["cells"].get("Qwen4")})
    on = next((x["T5 thinking on (side run)"] for x in f["t5"] if x["model"] == short(alias or "") and x["T5 thinking on (side run)"] != "-"), None) \
        or next((x["T5 thinking on (side run)"] for x in f["t5"] if x["model"].startswith("Qwen4") and x["T5 thinking on (side run)"] != "-"), "-")
    noth = arms["q4n1207"]
    shell = next((runs for (t, fx), runs in noth.items() if fx == "shell"), [])
    return {"alias": alias, "decided": decided, "rule_tag": rule, "rule": r["alias"], "rows": rows, "wins": wins, "ties": ties,
            "n": len(scored), "ntimed": len(timed), "tot": tot, "slow": tot["Qwen4"] / tot["KAT"] if tot["KAT"] else None,
            "q4tags": q4tags, "nmin": min((c["n"] for x in scored for c in x["cells"].values()), default=0),
            "kat_t5": t5_runs(v4res / "gate-rerun.tsv", KAT), "t5_on": on,
            "t5_off": "; ".join(x["T5 thinking off (booked gate; all runs)"] for x in f["t5"] if x["model"] == "Qwen4, thinking off") or "-",
            "nothink_shell": "fails %d of %d" % (sum(1 for x in shell if x["verdict"] == "FAIL"), len(shell)) if shell else "-",
            "cmp": compare(scored, "KAT", "Qwen3.6"), "mtp": mtp_gain(f["mtp"]), "rust_pending": not r["runs"]}


def deploy_html(d):
    e = html.escape
    tip = lambda t: ' tabindex="0" data-tip="%s"' % e(t, quote=True)
    kt5 = d["kat_t5"]
    kat_t5 = "%s (%d gate runs: %s)" % (statistics.median_low(kt5), len(kt5), ", ".join(kt5)) if kt5 else "-"
    slow = "%.1f×" % d["slow"] if d["slow"] else "?"
    pending = d["rule_tag"] and d["alias"] and d["rule_tag"] != d["alias"]
    h = '<div class="deploy">'
    h += '<div class="dcard d1"%s><div class="dk">Default: everyday coding</div><div class="dn"><code>claude-ol-kat</code></div><div class="dt"><code>%s</code></div>' % (
        tip("KAT-Coder-V2.5 is the fastest of the three: %.0f s of median session time over %d timed tasks, against %.0f s for Qwen3.6 and %.0f s for Qwen4. It wins %d of %d scored tasks. Tool calls: T5 %s." % (
            d["tot"]["KAT"], d["ntimed"], d["tot"]["Qwen3.6"], d["tot"]["Qwen4"], d["wins"]["KAT"], d["n"], kat_t5)), e(KAT))
    h += '<ul><li>Fastest: %.0f s median session time over %d tasks (Qwen4 %.0f s)</li><li>Tool-call gate T5 %s</li><li>Wins %d of %d scored tasks</li></ul></div>' % (
        d["tot"]["KAT"], d["ntimed"], d["tot"]["Qwen4"], e(kat_t5.split(" (")[0]), d["wins"]["KAT"], d["n"])
    qtip = "Qwen4-35B-A3B, %s, window 327680, 100%% GPU. Owner decision %s. Run it with thinking on, as Claude Code does (T5 with thinking on: %s)." % (
        short(d["alias"] or "?"), d["decided"] or "none", d["t5_on"])
    h += '<div class="dcard d2"%s><div class="dk">When correctness matters more than time</div><div class="dn"><code>claude-ol-qwen4</code></div><div class="dt"><code>%s</code></div>' % (
        tip(qtip), e(d["alias"] or "undecided"))
    if pending:
        h += '<div class="pend">Owner decision pending: rule B6-3 (12-10) points to <code>%s</code></div>' % e(d["rule_tag"])
    h += '<ul><li>Most correct: wins %d of %d scored tasks%s</li><li>About %s the session time of KAT (same %d tasks)</li><li>Thinking on only (thinking off: T5 %s)</li></ul>' % (
        d["wins"]["Qwen4"], d["n"], ", ties %d" % d["ties"] if d["ties"] else "", slow, d["ntimed"], e(d["t5_off"]))
    h += '<div class="dt">Qwen4 cells use tags: %s</div></div>' % e(", ".join(short(t) for t in d["q4tags"]))
    h += '<div class="dcard d3"%s><div class="dk">Do not deploy</div><ul>' % tip("Measured and rejected. The details are in the sections below.")
    ka, qa = d["cmp"]
    h += '<li><b>Qwen3.6-35B-A3B</b> (control): KAT, its fine-tune, is better on %d tasks (%s)%s</li>' % (
        len(ka), e(", ".join(ka)), "; Qwen3.6 is better on %s" % e(", ".join(qa)) if qa else "")
    h += '<li><b>Qwen4 thinking off</b>: T5 %s; shell %s</li>' % (e(d["t5_off"]), e(d["nothink_shell"]))
    h += '<li><b>Qwen4 shipped tag</b> (<code>-agentic</code>, MTP depth 4): MTP off generates %s</li></ul></div></div>' % (
        "%.0f%% faster" % d["mtp"] if d["mtp"] is not None else "faster")
    h += '<p class="hint">Open for the owner: %s The v7 gate (T5 with thinking off) still blocks Qwen4 formally; the T5 rule for thinking models is your decision.</p>' % e(d["rule"])
    h += '<h2 style="margin-top:18px">Where each model wins</h2><p class="hint">Median share of hidden checks and median session time (n=%d or more per cell). "Wins" means more than 3 points ahead (rule fixed before the data); within 3 points is a tie. "Ranges overlap" means the best run of another model reaches the winner\'s worst run. Hover or focus a cell for every run and the tag. The Qwen4 column uses the deployed tag where it ran, else the earlier tag (named in the tooltip).</p>' % d["nmin"]
    h += '<div class="scroll"><table class="mx"><thead><tr><th>task</th>' + "".join('<th>%s</th>' % w for w, _ in WHO) + '<th>result</th></tr></thead><tbody>'
    for x in d["rows"]:
        h += '<tr><td%s>%s <i class="i">i</i></td>' % (tip(x["info"]), e(x["label"]))
        for w, _ in WHO:
            c = x["cells"].get(w)
            if not c or c["score"] is None:
                h += '<td class="na">–</td>'
                continue
            cls = "win" if x["lead"] == [w] else "tie" if w in x["lead"] else ""
            mark = "" if c["tag"] == d["alias"] or w != "Qwen4" else "*"
            h += '<td class="%s"%s><b>%.0f%%%s</b><span class="w">%s</span></td>' % (
                cls, tip("%s, arm %s: %s" % (c["tag"], c["arm"], run_text(c["runs"]))), c["score"], mark,
                "%.0f s" % c["wall"] if c["wall"] is not None else "probe")
        h += '<td class="res">%s</td></tr>' % e(x["result"] if x["cells"] else "pending: waits for a free box")
    return h + '</tbody></table></div><p class="hint">* Qwen4 cell from an earlier tag, not the deployed one.</p>'


def render(ms, prof, published, stamp):
    v, lines = verdict(ms)
    fu, ru = followup_data(), rust_data()
    cv, clines = current_verdict()
    data = json.dumps({"models": ms, "tasks": TASKS, "colInfo": COL_INFO, "arm": ARM})
    return TEMPLATE.replace("__DATA__", data).replace("__CVERDICT__", html.escape(cv)).replace("__CLINES__", "".join("<li>%s</li>" % html.escape(x) for x in clines)).replace("__VERDICT__", html.escape(v)) \
        .replace("__LINES__", "".join("<li>%s</li>" % html.escape(x) for x in lines)) \
        .replace("__STAMP__", stamp).replace("__ARM__", ARM).replace("__OLLAMA__", html.escape(prof["ollama"] or "?")) \
        .replace("__PROFILE__", profile_html(prof)).replace("__FOLLOWUP__", followup_html(fu)).replace("__RUST__", rust_html(ru)).replace("__DEPLOY__", deploy_html(deploy_data(ms, fu, ru))).replace("__PUBLISHED__", published), v


def main(out=HERE / "report.html"):
    page, v = render(collect(), profile_data(), published_html(), datetime.now().strftime("%Y-%m-%d %H:%M"))
    out.write_text(page)
    print("report.html written. v7 gate:", v)


TEMPLATE = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Qwen4-35B-A3B round</title>
<style>
:root{color-scheme:light;--bg:#eefaf4;--surface:#f4fbf7;--card:#ffffff;--ink:#12322a;--ink2:#4a6b61;--muted:#7d968e;
--line:#d3ece2;--grid:#e3f3ec;--accent:#3cc99a;--accent-soft:#c9f2e2;
--s1:#1baf7a;--s2:#2a78d6;--s3:#eb6834;--s4:#6250d6;--s5:#e87ba4;--win:#c9f2e2;--warn:#fdebc8}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;--bg:#0f1a16;--surface:#14201b;--card:#18261f;
--ink:#e4f5ee;--ink2:#a9c7bc;--muted:#7f9d92;--line:#28423a;--grid:#1f332c;--accent:#48d6a6;--accent-soft:#1f3d33;
--s1:#199e70;--s2:#3987e5;--s3:#d95926;--s4:#9085e9;--s5:#d55181;--win:#2b7a5f;--warn:#5a4520}}
:root[data-theme="dark"]{color-scheme:dark;--bg:#0f1a16;--surface:#14201b;--card:#18261f;--ink:#e4f5ee;--ink2:#a9c7bc;--muted:#7f9d92;
--line:#28423a;--grid:#1f332c;--accent:#48d6a6;--accent-soft:#1f3d33;--s1:#199e70;--s2:#3987e5;--s3:#d95926;--s4:#9085e9;--s5:#d55181;--win:#2b7a5f;--warn:#5a4520}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1080px;margin:0 auto;padding:28px 16px 60px}
h1{font-size:26px;margin:0 0 4px;letter-spacing:-.01em}h2{font-size:17px;margin:0 0 4px}
.sub{color:var(--ink2);margin:0 0 20px}.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:16px 0;box-shadow:0 1px 0 var(--grid)}
.verdict{background:linear-gradient(135deg,var(--accent-soft),var(--card));border-color:var(--accent)}
.verdict p:not(.hint){font-size:18px;font-weight:600;margin:0 0 6px}.verdict p.hint{margin:6px 0}.verdict ul{margin:6px 0 0;padding-left:20px;color:var(--ink2)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;border-top:4px solid var(--c)}
.tile .n{font-size:28px;font-weight:700}.tile .l{color:var(--ink2);font-size:13px}.tile .r{color:var(--muted);font-size:12px}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 4px;font-size:13px;color:var(--ink2)}
.legend>span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--c);margin-right:6px;vertical-align:-1px}
.hint{color:var(--muted);font-size:13px;margin:0}
svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--ink2);font-size:12px}
.tip{position:fixed;pointer-events:none;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 10px;
font-size:13px;box-shadow:0 6px 20px rgba(0,40,30,.15);display:none;max-width:280px;z-index:9}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}
th{color:var(--ink2);font-weight:600;cursor:pointer;user-select:none}th[aria-sort]::after{content:" ↕";color:var(--muted)}
.i{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--accent-soft);color:var(--ink);
font-size:11px;font-weight:700;margin-left:4px;cursor:help;font-style:normal}
.dot{display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--c);margin-right:6px}
.role{font-size:11px;color:var(--muted);margin-left:4px}h3{font-size:14px;margin:14px 0 4px;color:var(--ink2)}table.plain th{cursor:default}
table.plain{width:100%;table-layout:auto}
table.plain td{white-space:normal;overflow-wrap:anywhere}table.plain th::after{content:none}
.deploy{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin:4px 0 10px}
.dcard{background:var(--card);border:1px solid var(--line);border-left:6px solid var(--c);border-radius:14px;padding:12px 14px;cursor:help}
.dcard.d1{--c:var(--s3)}.dcard.d2{--c:var(--s1)}.dcard.d3{--c:var(--muted)}
.dk{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink2)}.dn{font-size:22px;font-weight:700;margin:2px 0}
.dt{font-size:12px;color:var(--muted);overflow-wrap:anywhere}.dcard ul{margin:8px 0 0;padding-left:18px;font-size:14px}
table.mx td{text-align:center}table.mx th{text-align:center;cursor:default}table.mx th::after{content:none}table.mx td:first-child{text-align:left;cursor:help}
table.mx td[data-tip]{cursor:help}table.mx .w{display:block;font-size:11px;color:var(--muted)}
td.win{background:var(--win);box-shadow:inset 0 0 0 2px var(--accent);font-weight:700}td.tie{box-shadow:inset 0 0 0 2px var(--muted);background:var(--card)}
.pend{margin:6px 0 0;padding:4px 8px;border-radius:8px;background:var(--warn);font-size:13px}[data-tip]:focus{outline:2px solid var(--accent);outline-offset:1px}td.na{color:var(--muted)}
td.res{text-align:left!important;color:var(--ink2);font-size:13px}
details>summary{cursor:pointer;list-style:none}details>summary h2{display:inline}details>summary::before{content:"▸ ";color:var(--muted)}details[open]>summary::before{content:"▾ "}
h2.part{margin:28px 0 0;font-size:15px;color:var(--ink2);text-transform:uppercase;letter-spacing:.04em}
footer{color:var(--muted);font-size:12px;margin-top:24px}
</style></head><body><main>
<h1>Which model to deploy on the Ollama box</h1>
<p class="sub">Rounds v7, v7b, v7c · arms __ARM__, q4x1207, q4n1207, q4b1209, rs1209 · Ollama __OLLAMA__ · generated __STAMP__ from the result files by <code>make_report.py</code></p>
<section class="card verdict">__DEPLOY__</section>
<section class="card"><details><summary><h2>The evidence in short (round v7b, 12-09)</h2></summary><p><b>__CVERDICT__</b></p><ul>__CLINES__</ul></details></section>
<section class="card"><details><summary><h2>Formal v7 gate rule (T5 with thinking off)</h2></summary><p class="hint">The rule fixed before round v7. It runs T5 with thinking off, which Claude Code never does. The owner accepted Qwen4 for correctness work on 12-09; the T5 rule for thinking models is open.</p><p>__VERDICT__</p><ul>__LINES__</ul></details></section>
<h2 class="part">Details: round v7 tasks (Python, Qt/C++, GitLab, summary)</h2>
<section class="tiles" id="tiles"></section>
<section class="card"><h2>Correctness per task</h2><p class="hint">Median share of checks passed. Hover a bar for every run.</p>
<div class="legend" id="lg1"></div><div id="c1"></div></section>
<section class="card"><h2>Median session time per task</h2><p class="hint">Seconds of wall time with Claude Code; a session stops at 600 s. Shorter is better.</p>
<div class="legend" id="lg2"></div><div id="c2"></div></section>
<section class="card"><h2>Tool calls per session</h2><p class="hint">Median over all valid sessions.</p><div id="c3"></div></section>
<section class="card"><h2>Follow-up v7b: new tasks and better parameters (complete 12-09)</h2>__FOLLOWUP__</section>
<section class="card"><h2>Round v7c: Rust tasks (in progress)</h2>__RUST__</section>
<section class="card"><h2>Profile</h2>__PROFILE__</section>
<section class="card"><h2>Published benchmark values (claims, not measured here)</h2>__PUBLISHED__</section>
<section class="card"><h2>All numbers</h2><p class="hint">Click a column to sort. Hover (i) for what a column or a model means.</p>
<div class="scroll"><table id="tbl"></table></div></section>
<footer>Rule fixed before the data: ROUND_2026-11-02.md and README.md of this folder. Void runs (spill, reload, foreign model, crash) are not counted.</footer>
</main><div class="tip" id="tip"></div>
<script>
const D=__DATA__;const M=D.models;const T=D.tasks;const tip=document.getElementById("tip");
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const f=(x,d=0)=>{if(x==null)return"–";for(const[q,p]of[[1e9,"G"],[1e6,"M"],[1e3,"k"]]){if(Math.abs(x)>=q*0.9995){const v=x/q;return v.toFixed(Math.abs(v)<10?2:Math.abs(v)<100?1:0)+p}}return x.toFixed(d)};
function showTip(e,h){tip.innerHTML=h;tip.style.display="block";const x=Math.min(e.clientX+14,innerWidth-300);tip.style.left=x+"px";tip.style.top=(e.clientY+14)+"px"}
function hideTip(){tip.style.display="none"}
function legend(id,ms){document.getElementById(id).innerHTML=ms.map(m=>`<span style="--c:var(${m.color})">${m.name} <span class="role">${m.role}</span></span>`).join("")}
// tiles
document.getElementById("tiles").innerHTML=M.filter(m=>m.arm===D.arm).map(m=>`<div class="tile" style="--c:var(${m.color})">
<div class="l">${m.name} · ${m.role}</div><div class="n">${f(m.correct,1)}</div><div class="r">correctness · ${f(m.session)} s sessions · T5 ${m.t5} · n=${m.n}</div></div>`).join("");
function bars(id,ms,tasks,val,max,unit,tipf){
 const W=1000,H=300,L=44,R=10,TOP=14,B=34,g=tasks.length,gw=(W-L-R)/g,bw=Math.min(26,(gw-24)/ms.length-2);
 let s=`<svg viewBox="0 0 ${W} ${H}" role="img">`;
 for(let k=0;k<=4;k++){const v=max*k/4,y=TOP+(H-TOP-B)*(1-k/4);s+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="${css('--grid')}"/><text x="${L-6}" y="${y+4}" text-anchor="end">${Math.round(v)}${unit}</text>`}
 tasks.forEach((t,ti)=>{const x0=L+ti*gw+(gw-ms.length*(bw+2))/2;s+=`<text x="${L+ti*gw+gw/2}" y="${H-10}" text-anchor="middle">${t[1]}</text>`;
  if(ms.every(m=>val(m,t[0])==null))s+=`<text x="${L+ti*gw+gw/2}" y="${TOP+(H-TOP-B)*0.375+5}" text-anchor="middle" style="font-size:13px;fill:var(--muted,#888)">no data yet</text>`;
  ms.forEach((m,mi)=>{const v=val(m,t[0]);if(v==null)return;const h=Math.max(2,(H-TOP-B)*Math.min(v,max)/max),x=x0+mi*(bw+2),y=H-B-h;
   s+=`<path d="M${x},${H-B} V${y+4} q0,-4 4,-4 h${bw-8} q4,0 4,4 V${H-B} Z" fill="var(${m.color})" data-m="${mi}" data-t="${ti}" class="bar"/>`;
   if(bw>=14)s+=`<text x="${x+bw/2}" y="${y-4}" text-anchor="middle" style="font-size:11px;fill:var(--ink)">${Math.round(v)}</text>`;
   s+=`<rect x="${x-1}" y="${TOP}" width="${bw+2}" height="${H-TOP-B}" fill="transparent" data-m="${mi}" data-t="${ti}" class="hit"/>`})});
 s+=`<line x1="${L}" x2="${W-R}" y1="${H-B}" y2="${H-B}" stroke="${css('--line')}"/></svg>`;
 const el=document.getElementById(id);el.innerHTML=s;
 el.querySelectorAll(".hit").forEach(r=>{r.addEventListener("mousemove",e=>showTip(e,tipf(ms[+r.dataset.m],tasks[+r.dataset.t])));r.addEventListener("mouseleave",hideTip)})}
const runTxt=(m,t)=>(m.runs[t[0]]||[]).map(r=>`r${r.run}: ${r.score}${r.wall!=null?" · "+Math.round(r.wall)+" s":""}${r.calls?" · "+r.calls+" calls":""}${r.timeout?" · timeout":""}`).join("<br>")||"no valid run";
legend("lg1",M);bars("c1",M,T,(m,t)=>m.med[t],100,"%",(m,t)=>`<b>${m.name}</b> · ${t[1]}<br>median ${f(m.med[t[0]])}%<br>${runTxt(m,t)}`);
const S=T.filter(t=>t[0]!=="summary");legend("lg2",M);
bars("c2",M,S,(m,t)=>m.wall[t],600," s",(m,t)=>`<b>${m.name}</b> · ${t[1]}<br>median ${f(m.wall[t[0]])} s<br>${runTxt(m,t)}`);
bars("c3",M,[["calls","all sessions"]],(m)=>m.calls,Math.max(10,...M.map(m=>m.calls||0))*1.15,"",(m)=>`<b>${m.name}</b><br>median ${f(m.calls)} tool calls per session`);
// table
const cols=[["model",m=>m.name],["correct",m=>m.correct,1],["Python",m=>m.med.hard],["Qt/C++",m=>m.med.qtcpp],["GitLab",m=>m.med.gitlab],
["Summary",m=>m.med.summary],["T5",m=>parseInt(m.t5)||null,null,m=>m.t5],["n",m=>m.n],["session",m=>m.session],["calls",m=>m.calls],["gen",m=>m.gen],["prefill",m=>m.prefill]];
let sortK=1,dir=-1;
function table(){const rows=[...M].sort((a,b)=>{const x=cols[sortK][1](a),y=cols[sortK][1](b);if(x==null)return 1;if(y==null)return -1;return (x>y?1:x<y?-1:0)*dir});
 const esc=s=>s.replace(/"/g,"&quot;");
 let h="<thead><tr>"+cols.map((c,i)=>`<th data-i="${i}" aria-sort="none">${c[0]}${D.colInfo[c[0]]?`<i class="i" title="${esc(D.colInfo[c[0]])}">i</i>`:""}</th>`).join("")+"</tr></thead><tbody>";
 rows.forEach(m=>{h+="<tr>"+cols.map((c,i)=>{if(i===0)return `<td><span class="dot" style="--c:var(${m.color})"></span>${m.name}<span class="role">${m.role}</span><i class="i" title="${esc(m.info)}">i</i></td>`;
  const v=c[3]?c[3](m):c[1](m);return `<td>${typeof v==="string"?v:f(v,c[2]||0)}</td>`}).join("")+"</tr>"});
 document.getElementById("tbl").innerHTML=h+"</tbody>";
 document.querySelectorAll("#tbl th").forEach(th=>th.onclick=()=>{const i=+th.dataset.i;dir=(i===sortK)?-dir:-1;sortK=i;table()})}
document.querySelectorAll("[data-tip]").forEach(el=>{if(!el.dataset.tip)return;const t=()=>el.dataset.tip.replace(/&/g,"&amp;").replace(/</g,"&lt;");
 const at=()=>{const r=el.getBoundingClientRect();return{clientX:r.left,clientY:r.bottom}};
 el.addEventListener("mousemove",e=>showTip(e,t()));el.addEventListener("mouseleave",hideTip);
 el.addEventListener("focus",()=>showTip(at(),t()));el.addEventListener("blur",hideTip);
 el.addEventListener("click",()=>tip.style.display==="block"?hideTip():showTip(at(),t()))});
table();
</script></body></html>
"""

if __name__ == "__main__":
    main()
