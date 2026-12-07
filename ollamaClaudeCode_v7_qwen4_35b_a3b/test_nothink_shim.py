"""Tests of nothink_shim.py: only /v1/messages POST bodies change; streams pass through."""
import http.server
import json
import threading
import urllib.request

import nothink_shim as ns


def test_rewrite_messages_only():
    b, ch = ns.rewrite("/v1/messages?beta=true", "POST", json.dumps({"thinking": {"type": "adaptive"}, "x": 1}).encode())
    assert ch and json.loads(b) == {"thinking": {"type": "disabled"}, "x": 1}
    b2, ch2 = ns.rewrite("/v1/messages", "POST", b'{"model": "m"}')
    assert ch2 and json.loads(b2)["thinking"] == {"type": "disabled"}
    b3, ch3 = ns.rewrite("/api/chat", "POST", b'{"model": "m", "think": true}')
    assert ch3 and json.loads(b3) == {"model": "m", "think": False}
    assert json.loads(ns.rewrite("/api/generate", "POST", b'{"prompt": "hi"}')[0]) == {"prompt": "hi", "think": False}
    for path, method in (("/api/ps", "GET"), ("/api/show", "POST"), ("/v1/messages/count_tokens", "POST")):
        body = b'{"thinking": {"type": "adaptive"}}'
        assert ns.rewrite(path, method, body) == (body, False)
    assert ns.rewrite("/v1/messages", "POST", None) == (None, False)


def _serve(handler):
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def test_end_to_end(tmp_path):
    seen = {}

    class Up(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            seen["body"] = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            seen["auth"] = self.headers.get("x-api-key")
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            for i in range(3):
                self.wfile.write(b"data: %d\n\n" % i); self.wfile.flush()
        def do_GET(self):
            self.send_response(404); self.send_header("Content-Length", "2"); self.end_headers(); self.wfile.write(b"no")
        def log_message(self, *a): pass

    up = _serve(Up)
    log = tmp_path / "shim.log"
    shim = _serve(ns.make_handler("http://127.0.0.1:%d" % up.server_port, str(log)))
    base = "http://127.0.0.1:%d" % shim.server_port
    req = urllib.request.Request(base + "/v1/messages", data=b'{"model": "m", "thinking": {"type": "adaptive"}}',
                                 headers={"content-type": "application/json", "x-api-key": "ollama"})
    with urllib.request.urlopen(req) as r:
        assert r.headers["Content-Type"] == "text/event-stream"
        assert r.read() == b"data: 0\n\ndata: 1\n\ndata: 2\n\n"
    assert seen["body"] == {"model": "m", "thinking": {"type": "disabled"}} and seen["auth"] == "ollama"
    try:
        urllib.request.urlopen(base + "/api/ps")
        raise AssertionError("expected 404")
    except urllib.error.HTTPError as e:
        assert e.code == 404 and e.read() == b"no"
    lines = log.read_text().splitlines()
    assert [l.split("\t")[1:] for l in lines] == [["POST", "/v1/messages", "1"], ["GET", "/api/ps", "0"]]
    up.shutdown(); shim.shutdown()
