"""test_chain.py -- run v7-chain.sh steps 1-3 against a fake Ollama server on localhost.

The fake server starts on the old version and "upgrades" after a few polls. It answers the ladder
with a spill at 1M, a silent window cap at 786432 and a fit at 524288. The chain must pick 524288,
never the capped rung, and stop loudly when nothing fits.
"""
import json
import os
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
SRC = "qwen4:35b-a3b-q4_K_M"


class Fake:
    def __init__(self, fits):
        self.polls = 0
        self.models = set()
        self.loaded = {}
        self.fits = fits if callable(fits) else fits.get   # ctx -> (size, vram, context_length) or None
        self.log = []


def handler(fake):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def reply(self, obj):
            b = json.dumps(obj, separators=(",", ":")).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def body(self):
            n = int(self.headers.get("Content-Length") or 0)
            return json.loads(self.rfile.read(n) or b"{}")

        def do_GET(self):
            if self.path == "/api/version":
                fake.polls += 1
                return self.reply({"version": "0.40.11" if fake.polls < 3 else "0.40.21"})
            if self.path == "/api/ps":
                return self.reply({"models": [dict(name=t, model=t, size=s, size_vram=v, context_length=c)
                                              for t, (s, v, c) in fake.loaded.items()]})
            self.send_error(404)

        def do_POST(self):
            b = self.body()
            fake.log.append((self.path, b))
            name = b.get("name") or b.get("model")
            if self.path == "/api/show":
                return self.reply({"modelfile": "FROM x"} if name in fake.models else {"error": "not found"})
            if self.path == "/api/pull":
                fake.models.add(name)
                return self.reply({"status": "success"})
            if self.path == "/api/create":
                fake.models.add(name)
                fake.ctx = getattr(fake, "ctx", {})
                fake.ctx[name] = b["parameters"]["num_ctx"]
                return self.reply({"status": "success"})
            if self.path == "/api/generate":
                if b.get("keep_alive") == 0:
                    fake.loaded.pop(name, None)
                else:
                    got = fake.fits(fake.ctx[name])
                    if got:
                        fake.loaded[name] = got
                return self.reply({"response": "", "done": True})
            self.send_error(404)
    return H


def run_chain(tmp_path, fits):
    fake = Fake(fits)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler(fake))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    stub = tmp_path / "bin"
    stub.mkdir(exist_ok=True)
    (stub / "notify-send").write_text("#!/bin/sh\nexit 0\n")
    (stub / "notify-send").chmod(0o755)
    env = dict(os.environ, V7_HOST="127.0.0.1", V7_PORT=str(srv.server_address[1]), V7_RES=str(tmp_path / "res"),
               V7_POLL="0", V7_SETTLE="0", V7_STOP_AFTER="ladder", PATH="%s:%s" % (stub, os.environ["PATH"]))
    try:
        p = subprocess.run(["bash", str(HERE / "v7-chain.sh")], env=env, capture_output=True, text=True, timeout=300)
    finally:
        srv.shutdown()
    return p, fake, tmp_path / "res"


GB = 10**9


def box(ctx):
    """A fake box: 1M spills, 786432 is silently capped, anything up to 600000 fits."""
    if ctx == 786432:
        return (34 * GB, 34 * GB, 262144)
    if ctx <= 600000:
        return (30 * GB, 30 * GB, ctx)
    return (50 * GB, 35 * GB, ctx)


def test_ladder_picks_largest_real_fit(tmp_path):
    fits = box
    p, fake, res = run_chain(tmp_path, fits)
    log = (res / "v7.log").read_text()
    assert p.returncode == 0, log + p.stderr
    assert "V7-TEST-STOP" in log and "Ollama 0.40.21" in log
    rows = [r.split("\t") for r in (res / "ladder.tsv").read_text().splitlines()[1:]]
    assert [(r[1], r[3]) for r in rows] == [
        ("1048576", "spilled"), ("786432", "capped"), ("524288", "resident"),      # the ladder
        ("655360", "spilled"), ("589824", "resident"), ("622592", "spilled")]      # the bisection
    assert (res / "max_ctx").read_text().strip() == "589824"
    # 12-07: no headroom (rule 5): the benchmark window is the largest fit
    assert (res / "bench_tag").read_text().strip() == "qwen4:35b-a3b-q4km-ctx589k-agentic"
    assert fake.loaded == {}                                        # everything unloaded again
    assert ("/api/pull", {"name": SRC, "stream": False}) in fake.log
    for m in ("upgraded", "pulled", "ladder"):
        assert (res / ("done-" + m)).exists()
    # a re-run is idempotent: no new pull, no new ladder rows
    n = len(fake.log)
    p2, fake2, _ = run_chain(tmp_path, fits)
    assert p2.returncode == 0
    assert not any(path in ("/api/pull", "/api/generate") for path, _ in fake2.log)
    assert len((res / "ladder.tsv").read_text().splitlines()) == 7
    assert n > 0


def test_nothing_fits_stops_loudly(tmp_path):
    fits = {c: (50 * GB, 30 * GB, c) for c in (1048576, 786432, 524288, 393216, 262144, 200000, 160000, 131072)}
    p, _, res = run_chain(tmp_path, fits)
    assert p.returncode == 3
    assert "does not fit at 131072" in (res / "v7.log").read_text()
    assert not (res / "max_ctx").exists()


@pytest.mark.parametrize("fits", [{}])
def test_load_failure_is_absent_not_fit(tmp_path, fits):
    p, _, res = run_chain(tmp_path, fits)
    assert p.returncode == 3
    assert set(r.split("\t")[3] for r in (res / "ladder.tsv").read_text().splitlines()[1:]) == {"absent"}


def test_first_rung_fits_no_bisection(tmp_path):
    p, _, res = run_chain(tmp_path, lambda c: (30 * GB, 30 * GB, c))
    assert p.returncode == 0
    assert (res / "max_ctx").read_text().strip() == "1048576"
    assert len((res / "ladder.tsv").read_text().splitlines()) == 2


S15_LINES = {
    "  {t} spilled: size 50 size_vram 30": True,
    "  {t} did not load: out of memory": True,
    "  {t} is left out of this run; nothing deleted": True,
    "  void twice: {t} is left out of the remaining rounds": True,
    "  {t} resident: 33 GB, 100% GPU": False,
    "  qwen3.6:35b-a3b-q4_K_M-agentic spilled: size 1 size_vram 0": False,
}


@pytest.mark.parametrize("t", ["qwen4:35b-a3b-q4km-ctx524k-agentic", "kat-coder-v2.5:q5km-ctx256k-agentic"])
@pytest.mark.parametrize("line,hit", S15_LINES.items())
def test_s15_left_out_guard_pattern(tmp_path, line, hit, t):
    """The grep in step 5 must catch every way s15 leaves any of the three models out (12-07:
    the control was left out and the chain went on), and nothing about another model."""
    src = (HERE / "v7-chain.sh").read_text()
    assert 'for T in "$BT" "$CONTROL" "$KAT"; do' in src
    pat = src.split('grep -E "')[1].split('" "$SLOG"')[0]
    log = tmp_path / "s15.log"
    log.write_text(line.format(t=t) + "\n")
    r = subprocess.run(["bash", "-c", 'T="$1"; grep -E "%s" "$2" >/dev/null' % pat, "x", t, str(log)])
    assert (r.returncode == 0) is hit
