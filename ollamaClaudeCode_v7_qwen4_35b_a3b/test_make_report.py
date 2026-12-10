import json

import make_report as mr


def entry(correct, walls=100.0):
    return {"tasks": {"hard": [1.0], "qtcpp": [0.9], "gitlab": [0.8], "summary": [0.75]},
            "walls": {"hard": [walls], "qtcpp": [walls], "gitlab": [walls]},
            "void": [], "speed": {"cold": {"prefill_tps": "3000", "gen_tps": "80"}},
            "correct": correct, "session_s": 3 * walls, "t5": "8/8", "n": 3, "ranked": True}


def session_rows(tag, wall):
    return [{"model": tag, "thinking": "on", "fixture": fx, "run": str(r), "hidden": "9/10",
             "wall_s": str(wall), "calls": "7", "note": "timeout" if r == 3 else ""}
            for fx in ("hard", "qtcpp", "gitlab") for r in (1, 2, 3)]


def fake_data(monkeypatch, by):
    monkeypatch.setattr(mr.rc, "summarize", lambda arm: by)
    monkeypatch.setattr(mr.rc, "void_reason", lambda *a: None)
    monkeypatch.setattr(mr.rc, "summary_rows", lambda arm: {
        (mr.Q4, 1): {"void": "", "score": "12/16", "wall_s": "200", "words": "440"},
        (mr.Q36, 1): {"void": "spill", "score": "", "wall_s": "", "words": ""}})
    rows = session_rows(mr.Q4, 50) + session_rows(mr.Q36, 120)
    monkeypatch.setattr(mr, "tsv_rows", lambda arm: rows)


def test_bench_tag(tmp_path):
    assert mr.bench_tag(tmp_path) == "qwen4:35b-a3b-q4km-ctx200k-agentic"
    (tmp_path / "bench_tag").write_text("qwen4:35b-a3b-q4km-ctx160k-agentic\n")
    assert mr.bench_tag(tmp_path) == "qwen4:35b-a3b-q4km-ctx160k-agentic"


def test_collect_and_verdict(monkeypatch):
    by = {mr.Q4: entry(95.0, 50), mr.Q36: entry(90.0, 120), mr.KAT: entry(90.0, 60)}
    by[mr.Q36]["void"] = ["hard r2: spill"]
    fake_data(monkeypatch, by)
    ms = mr.collect()
    assert [m["tag"] for m in ms] == [mr.Q4, mr.Q36, mr.KAT]
    q4 = ms[0]
    assert q4["totals"] == [150.0, 150.0, 150.0] and q4["calls"] == 7 and q4["gen"] == 80.0
    assert q4["runs"]["summary"][0]["score"] == "12/16" and q4["runs"]["hard"][2]["timeout"]
    assert ms[2]["totals"] == []                   # KAT has no session rows in the fake TSV
    v, lines = mr.verdict(ms)
    assert "new default" in v
    assert any("better than" in x and "clearly faster" in x for x in lines)
    assert any("void run" in x for x in lines)


def test_collect_skips_missing(monkeypatch):
    fake_data(monkeypatch, {mr.KAT: entry(90.0)})
    assert [m["tag"] for m in mr.collect()] == [mr.KAT]


def test_tsv_and_profile(tmp_path):
    assert mr.read_tsv(tmp_path / "none.tsv") == []
    res, v4 = tmp_path / "r", tmp_path / "v4"
    res.mkdir(), v4.mkdir()
    (res / "ladder.tsv").write_text("ollama\tnum_ctx\ttag\tstate\tsize\tsize_vram\tcontext_length\n"
                                    "0.40.21\t1048576\tt1\tspilled\t50000000000\t35000000000\t1048576\n"
                                    "0.40.21\t786432\tt2\tresident\t34000000000\t34000000000\t786432\n")
    (res / "profile.json").write_text(json.dumps({"t2": {
        "residency": "resident", "size": 34e9, "size_vram": 34e9, "context_length": 786432,
        "tools": ["write_file"], "args_ok": True, "thinking_chars": 10, "gen_tps": 90.5}}))
    (v4 / "tokrate.tsv").write_text("ollama\tmodel\tprompt_words\tprompt_tok\tgen_tok\tprefill_tps\tgen_tps\tload_s\ttotal_s\n"
                                    "0.40.21\tqwen4:x\t0\t20\t100\t80\t95\t9\t10\n"
                                    "0.33.3\tqwen4:x\t0\t20\t100\t80\t95\t9\t10\n"
                                    "0.40.21\t%s\t0\t20\t100\t80\t130\t9\t10\n"
                                    "0.40.21\tother\t0\t20\t100\t80\t130\t9\t10\n" % mr.Q36)
    (v4 / "overflow.tsv").write_text("model\tnum_ctx\tsent_tok_est\tregime\tprompt_eval\tdetail\n"
                                     "qwen4:x\t786432\t825000\tERROR_400\t\tx\nother\t1\t1\tOTHER\t1\tx\n")
    (v4 / "gate-rerun.tsv").write_text("other\tT5\t6/8\tflaky\n%s\tT5\t6/8\tflaky\nbad line\n%s\tT5\t7/8\tflaky\n" % (mr.Q4, mr.Q4))
    (v4 / ("summary-%s.tsv" % mr.ARM)).write_text("model\trun\tphase\tscore\tprompt_tok\tprefill_s\tgen_tps\twall_s\tvoid\n"
                                                  "%s\t1\tcold\t14/16\t151432\t82.5\t67.6\t126.5\t\nother\t1\tcold\t1/16\t1\t1\t1\t1\t\n" % mr.Q4)
    (v4 / "needle-v2.raw.jsonl").write_text(json.dumps({"model": "qwen4:x", "prompt_eval_count": 146968, "done_reason": "stop",
                                                        "message": {"content": "CRIMSON-PANGOLIN-4471"}}) +
                                            "\nnot json\n" + json.dumps({"error": "too long"}) + "\n")
    p = mr.profile_data(res, v4)
    assert p["ollama"] == "0.40.21" and len(p["tokrate"]) == 2 and len(p["overflow"]) == 1
    assert p["t5"] == [{"model": mr.Q4, "T5": "7/8", "label": "flaky"}] and len(p["probe"]) == 1 and len(p["needle"]) == 1
    h = mr.profile_html(p)
    assert "35.0 GB" in h and "write_file" in h and "ERROR_400" in h and "90.5" in h
    assert "7/8" in h and "14/16" in h and "147k" in h and "151k" in h
    empty = mr.profile_data(tmp_path / "x", tmp_path / "y")
    assert empty["ollama"] is None and "No data yet" in mr.profile_html(empty)


def test_published(tmp_path):
    assert "No data yet" in mr.published_html(tmp_path / "none.json")
    h = mr.published_html(mr.HERE / "published.json")
    assert "SWE-bench Verified" in h and "73.4" in h


def test_render_and_main(monkeypatch, tmp_path):
    fake_data(monkeypatch, {})
    out = tmp_path / "report.html"
    mr.main(out)
    page = out.read_text()
    assert page.startswith("<!doctype html>") and "Not enough data" in page
    for marker in ("__DATA__", "__VERDICT__", "__PROFILE__", "__PUBLISHED__", "__OLLAMA__", "__STAMP__", "pi1118"):
        assert marker not in page
    data = json.loads(page.split("const D=")[1].split(";const M=")[0])
    assert data["arm"] == mr.ARM == "q4w1207" and set(data["colInfo"]) >= {"correct", "T5", "session"}
    for tag, _, _, _, info in mr.MODELS:      # the (i) text: at most five sentences
        assert info.count(". ") + 1 <= 5, tag
    assert mr.fmt(None) == "-" and mr.fmt(1.26, 1) == "1.3"


def test_gpu_shared():
    def t(*v):
        return [{"model": mr.Q36, "gen_tps": str(x)} for x in v] + [{"model": "other", "gen_tps": "1"}]
    assert mr.gpu_shared(t(130, 130)) == (130, 130, False)
    assert mr.gpu_shared(t(130, 131, 129, 100, 101, 99))[2] is True
    assert mr.gpu_shared(t(130)) is None and mr.gpu_shared(t(1, 2, 3)) is None
    p = {"ollama": "x", "ladder": [], "smoke": {}, "tokrate": t(130, 100), "overflow": []}
    assert "GPU shared" in mr.profile_html(p)
    p["tokrate"] = t(130, 128)
    assert "speed numbers stand" in mr.profile_html(p)


def test_si_prefix():
    """Owner, 12-07: numbers in the report use SI prefixes."""
    cases = {327680: "328k", 2046.6: "2.05k", 1048576: "1.05M", 999999: "1.00M", 999.6: "1.00k",
             35113: "35.1k", 4e9: "4.00G", -2500: "-2.50k"}
    for x, want in cases.items():
        assert mr.si(x) == want, x
    assert mr.si(999.4, 1) == "999.4" and mr.si(36, 0) == "36"
    assert mr.si_cell("1048576") == "1.05M" and mr.si_cell("5881.2 tok/s") == "5.88k tok/s"
    for keep in ("25.2 GB", "14/16", "0.40.21", "qwen4:35b-a3b", "82.5", "ERROR_400", ""):
        assert mr.si_cell(keep) == keep
    assert mr.fmt(None) == "-" and mr.fmt(151432) == "151k"


def test_speed_table_medians_and_nofit(tmp_path):
    p = tmp_path / "s.tsv"
    h = "date\tknob\tmodel\trep\tprompt\tprompt_tok\tprefill_tps\teval_tok\tgen_tps\tsize_vram_gb\n"
    rows = ["d\tbase\tqwen4:x-mtp0\t1\tpre9k\t1\t3000\t1\t90\t25",
            "d\tbase\tqwen4:x-mtp0\t1\tpre35k\t1\t3200\t1\t91\t25",
            "d\tbase\tqwen4:x-mtp0\t1\tpy\t1\t300\t1\t100\t25",
            "d\tbase\tqwen4:x-mtp0\t1\tsh\t1\t300\t1\t104\t25",
            "d\tnb2048\tqwen4:x-nb2048\t1\tnofit\t-\t-\t-\t-\t-"]
    p.write_text(h + "\n".join(rows) + "\n")
    t = {r["setting"]: r for r in mr.speed_table(p, "knob")}
    assert t["base"]["prefill tok/s (median)"] == "3100"
    assert t["base"]["gen tok/s (median)"] == "102.0"
    assert t["base"]["rows"] == 4
    assert t["nb2048"]["fits at 327680"].startswith("no")
    assert mr.speed_table(tmp_path / "missing.tsv", "knob") == []


def test_current_verdict_uses_the_owner_alias(tmp_path):
    (tmp_path / "owner-decisions.json").write_text('{"t": {"alias_tag": "qwen4:x-best"}}')
    head, lines = mr.current_verdict(tmp_path, tmp_path)
    assert "qwen4:x-best" in head and "KAT stays the default" in head
    assert len(lines) == 5


def test_rust_data_alias_rule_arm_and_state(tmp_path):
    res, v4 = tmp_path / "r", tmp_path / "v4"
    res.mkdir(); v4.mkdir()
    hdr = "tag\tmodel\tat\tprefill_tok\tprefill_tok_s\tgen_tok\tgen_tok_s\tload_s\tgen_wall_s\n"
    (res / "speed-alias-rs1209.tsv").write_text(hdr
        + "mtp0\tqwen4:x-mtp0\t-\t1\t3000\t1\t100\t1\t1\n"
        + "best\tqwen4:x-best\t-\t1\t3294\t1\t99\t1\t1\n")
    plan = tmp_path / "plan.md"
    plan.write_text("x\nState (12-10 09:40): **C4 waits** for `x`.\n")
    r = mr.rust_data(res, v4, plan)
    assert "+9.8%" in r["alias"] and "-mtp0 becomes" in r["alias"]
    assert r["arm"] == [] and r["state"] == "12-10 09:40: C4 waits for x."
    assert "No session booked" in mr.rust_html(r)
    (v4 / "cc-session-rs1209.tsv").write_text("model\tfixture\thidden\tverdict\twall_s\n"
        + "kat\trsini\t7/14\tPASS\t100\nkat\trsini\t14/14\tPASS\t300\n")
    r = mr.rust_data(res, v4, tmp_path / "none.md")
    assert r["arm"][0]["hidden checks (median)"] == "75%" and r["state"] == "-"
    assert "<table" in mr.rust_html(r)
