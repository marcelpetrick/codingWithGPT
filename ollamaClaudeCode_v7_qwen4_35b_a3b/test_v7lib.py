import io
import json

import pytest

import v7lib


def ps(*models):
    return json.dumps({"models": list(models)})


def test_version():
    assert v7lib.version_ok("0.40.21")
    assert v7lib.version_ok("0.41.0")
    assert v7lib.version_ok("v0.40.22-rc1")
    assert not v7lib.version_ok("0.40.11")
    assert not v7lib.version_ok("0.40.2")      # numeric, not string compare
    with pytest.raises(ValueError):
        v7lib.parse_version("")


def test_tag_and_body():
    assert v7lib.tag(200000) == "qwen4:35b-a3b-q4km-ctx200k-agentic"
    assert v7lib.tag(1048576) == "qwen4:35b-a3b-q4km-ctx1048k-agentic"
    b = v7lib.create_body(131072)
    assert b["from"] == "qwen4:35b-a3b-q4_K_M"
    assert b["parameters"]["num_ctx"] == 131072 and b["parameters"]["presence_penalty"] == 0
    assert list(v7lib.LADDER) == sorted(v7lib.LADDER, reverse=True)
    assert v7lib.BENCH_CTX in v7lib.LADDER


def test_residency_states():
    t = "x:1"
    assert v7lib.residency(ps({"name": t, "size": 10, "size_vram": 10}), t)[0] == "resident"
    assert v7lib.residency(ps({"name": t, "size": 10, "size_vram": 9}), t)[0] == "spilled"
    assert v7lib.residency(ps({"model": t, "size": 10}), t)[0] == "spilled"
    assert v7lib.residency(ps({"name": "other", "size": 1, "size_vram": 1}), t) == ("absent", 0, 0, 0)
    capped = ps({"name": t, "size": 10, "size_vram": 10, "context_length": 4096})
    assert v7lib.residency(capped, t, 200000)[0] == "capped"
    assert v7lib.residency(capped, t)[0] == "resident"
    for bad in ("", "{}", "null", "not json"):
        with pytest.raises(ValueError):
            v7lib.residency(bad, t)


def test_assess_chat():
    r = v7lib.assess_chat({"message": {"thinking": "abc", "content": "", "tool_calls": [
        {"function": {"name": "write_file", "arguments": {"path": "a"}}}]},
        "eval_count": 100, "eval_duration": 2e9})
    assert r == {"tools": ["write_file"], "args_ok": True, "thinking_chars": 3, "content_chars": 0, "gen_tps": 50.0}
    r = v7lib.assess_chat({"message": {"content": "no tool"}})
    assert r["tools"] == [] and r["args_ok"] is False and r["gen_tps"] is None
    r = v7lib.assess_chat({"message": {"tool_calls": [{"function": {"name": "w", "arguments": "{}"}}]}})
    assert r["args_ok"] is False                 # arguments as a string is a parser defect


def test_totals_and_faster():
    assert v7lib.run_totals({1: {"a": 1, "b": 2, "c": 3}, 2: {"a": 1}}) == [6]
    assert v7lib.faster([50, 60, 70], [100, 110, 120])
    assert not v7lib.faster([50, 60, 101], [100, 110, 120])   # ranges overlap
    assert not v7lib.faster([80, 85, 90], [100, 110, 120])    # not 25% shorter
    assert not v7lib.faster([], [1])


def m(correct, t5="8/8", n=3, totals=None):
    return {"correct": correct, "t5": t5, "n": n, "totals": totals or []}


def test_verdict_branches():
    assert v7lib.verdict(None, None, None)[0].startswith("Not enough")
    assert v7lib.verdict(m(None), None, None)[0].startswith("Not enough")
    assert "new default" in v7lib.verdict(m(95), m(90), m(90))[0]
    assert "extra alias" in v7lib.verdict(m(92), m(90), m(90))[0]
    assert "less correct" in v7lib.verdict(m(80), m(90), m(90))[0]
    assert "tool-call gate" in v7lib.verdict(m(99, t5="6/8"), m(90), m(90))[0]
    assert "tool-call gate" in v7lib.verdict(m(99, t5="-"), m(90), m(90))[0]
    assert "KAT has no score" in v7lib.verdict(m(95), None, None)[0]
    assert v7lib.verdict(m(95, n=2), m(90), m(90))[0].startswith("Preliminary")
    assert v7lib.verdict(m(95), m(90), None)[0].startswith("Preliminary")


def test_verdict_vs_qwen36():
    fast, slow = [50, 55, 60], [100, 110, 120]
    line = v7lib.verdict(m(95, totals=fast), m(90, totals=slow), m(90))[1][0]
    assert "better than" in line and "clearly faster" in line
    line = v7lib.verdict(m(91, totals=slow), m(90, totals=fast), m(90))[1][0]
    assert "the same as" in line and "clearly slower" in line
    line = v7lib.verdict(m(80, totals=fast), m(90, totals=fast), m(90))[1][0]
    assert "worse than" in line and "not clearly" in line


def test_cli(capsys):
    assert v7lib.main(["x", "version-ok", "0.40.21"]) == 0
    assert v7lib.main(["x", "version-ok", "0.40.11"]) == 1
    assert v7lib.main(["x", "tag", "200000"]) == 0
    assert v7lib.main(["x", "create-body", "200000"]) == 0
    assert v7lib.main(["x", "ladder"]) == 0
    out = capsys.readouterr().out.split("\n")
    assert out[0] == "qwen4:35b-a3b-q4km-ctx200k-agentic"
    assert json.loads(out[1])["parameters"]["num_ctx"] == 200000
    assert out[2].split()[0] == "1048576"
    good = io.StringIO(ps({"name": "t", "size": 5, "size_vram": 5, "context_length": 9}))
    assert v7lib.main(["x", "residency", "t", "9"], good) == 0
    assert capsys.readouterr().out.strip() == "resident 5 5 9"
    assert v7lib.main(["x", "residency", "t"], io.StringIO(ps())) == 1
    assert v7lib.main(["x", "residency", "t"], io.StringIO("")) == 3
    assert "READ-FAILED" in capsys.readouterr().out
    assert v7lib.main(["x"]) == 2
    assert v7lib.main(["x", "nope"]) == 2


def test_probe():
    assert v7lib.probe(524288, 786432) == 655360
    assert v7lib.probe(524288, 557056) is None          # one step apart: done
    assert v7lib.probe(131072, 160000) is None          # mid rounds down onto lo
    lo, hi = 524288, 786432                             # converges on a box that fits up to 600000
    while (p := v7lib.probe(lo, hi)) is not None:
        lo, hi = (p, hi) if p <= 600000 else (lo, p)
    assert lo == 589824 and hi - lo <= v7lib.STEP


def test_cli_probe(capsys):
    assert v7lib.main(["x", "probe", "524288", "786432"]) == 0
    assert capsys.readouterr().out.strip() == "655360"
    assert v7lib.main(["x", "probe", "524288", "557056"]) == 1


def rows(*pts):
    return [{"num_ctx": str(c), "size": str(sz)} for c, sz in pts]


def test_headroom():
    GB = 10**9
    lad = rows((1048576, 50 * GB), (524288, 30 * GB), (655360, 0))       # the absent rung has no size
    assert abs(v7lib.bytes_per_token(lad) - 20 * GB / 524288) < 1e-6
    H = 2 * GB
    assert v7lib.bench_ctx(589824, lad, H) == 524288
    assert v7lib.bench_ctx(1048576, rows((1048576, 30 * GB)), H) == 1048576 - 2 * v7lib.STEP   # no slope
    assert v7lib.bytes_per_token(rows((1, 5), (2, 5))) is None                                  # flat
    assert v7lib.bench_ctx(140000, lad, H) == 131072                                            # floor
    assert v7lib.bench_ctx(100000, lad, H) == 100000                                            # never above max
    assert v7lib.bench_ctx(589824, lad) == 589824                                               # 12-07: no headroom


def test_slope_resident_rows_only():
    """The 12-04 ladder: spilled rows made the slope too flat. Only resident rows count."""
    lad = [{"num_ctx": c, "size": sz, "state": st} for c, sz, st in (
        ("1048576", "28138211896", "spilled"), ("393216", "38390275763", "spilled"),
        ("262144", "24605706156", "resident"), ("327680", "25199934174", "resident"),
        ("360448", "38896517770", "spilled"))]
    assert abs(v7lib.bytes_per_token(lad) - (25199934174 - 24605706156) / 65536) < 1e-6
    assert v7lib.bench_ctx(327680, lad) == 327680


def test_cli_bench_ctx(capsys):
    tsv = "num_ctx\tsize\n1048576\t50000000000\n524288\t30000000000\n"
    assert v7lib.main(["x", "bench-ctx", "589824"], io.StringIO(tsv)) == 0
    assert capsys.readouterr().out.strip() == "589824"


def test_needle_words(capsys):
    """Finding 6: the 90% needle must stay inside the window at Qwen4's 1.84 tokens per word."""
    w = v7lib.needle_words(327680)
    assert w * v7lib.TPW <= 0.9 * 327680 < (w + 1) * v7lib.TPW
    assert 327680 * 9 // 15 * v7lib.TPW > 327680        # the old formula overflowed the window
    assert v7lib.main(["x", "needle-words", "327680"]) == 0
    assert capsys.readouterr().out.strip() == str(w)


def test_t5_ok_uses_the_rate_not_the_count():
    assert v7lib.t5_ok("7/8") and v7lib.t5_ok("14/16") and v7lib.t5_ok("8/8")
    assert not v7lib.t5_ok("6/8") and not v7lib.t5_ok("9/16") and not v7lib.t5_ok("11/16")
    assert not v7lib.t5_ok("-") and not v7lib.t5_ok("3/0") and not v7lib.t5_ok(None)
