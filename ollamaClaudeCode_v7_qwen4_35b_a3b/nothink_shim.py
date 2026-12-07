#!/usr/bin/env python3
"""B4 of round v7b: a local proxy that turns Qwen4's thinking off for Claude Code.

Why: Claude Code 2.1.337 never sends `thinking: {type: disabled}`. MAX_THINKING_TOKENS=0 and
CLAUDE_CODE_DISABLE_THINKING=1 only drop the field, and Ollama 0.40.21 then thinks at "high".
A Modelfile `PARAMETER think false` is dropped by Ollama (probes of 12-07 14:00).

What it changes: the body of POST /v1/messages (thinking: disabled) and of POST /api/chat and
/api/generate (think: false, for the summary probe and warm-ups).
Everything else (paths, headers, other bodies, the streamed answer) passes through unchanged.
Every changed request is counted in the log, so an arm can prove the shim was in the path.

Usage: nothink_shim.py --listen 18081 --upstream http://192.168.100.67:11434 --log FILE
"""
import argparse
import http.server
import json
import time
import urllib.error
import urllib.request

HOP = {"host", "content-length", "connection", "transfer-encoding", "accept-encoding", "keep-alive"}


def rewrite(path, method, body):
    """Returns (new_body, changed). Only POST bodies of the three generation endpoints change."""
    p = path.split("?", 1)[0]
    if method != "POST" or not body or p not in ("/v1/messages", "/api/chat", "/api/generate"):
        return body, False
    d = json.loads(body)
    if p == "/v1/messages":
        d["thinking"] = {"type": "disabled"}
    else:
        d["think"] = False
    return json.dumps(d).encode(), True


def make_handler(upstream, log):
    class H(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def _do(self):
            n = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(n) if n else None
            body, changed = rewrite(self.path, self.command, body)
            if log:
                with open(log, "a") as f:
                    f.write("%s\t%s\t%s\t%s\n" % (time.strftime("%m-%d %H:%M:%S"), self.command, self.path, int(changed)))
            hdrs = {k: v for k, v in self.headers.items() if k.lower() not in HOP}
            req = urllib.request.Request(upstream + self.path, data=body, method=self.command, headers=hdrs)
            try:
                r = urllib.request.urlopen(req, timeout=900)
            except urllib.error.HTTPError as e:
                r = e
            self.send_response(r.status if hasattr(r, "status") else r.code)
            for k, v in r.headers.items():
                if k.lower() not in HOP:
                    self.send_header(k, v)
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
            while True:
                chunk = r.read1(65536) if hasattr(r, "read1") else r.read(65536)
                if not chunk:
                    break
                self.wfile.write(b"%x\r\n%s\r\n" % (len(chunk), chunk))
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")

        do_GET = do_POST = do_DELETE = _do

        def log_message(self, *a):
            pass
    return H


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--listen", type=int, default=18081)
    p.add_argument("--upstream", default="http://192.168.100.67:11434")
    p.add_argument("--log", default="")
    a = p.parse_args(argv)
    http.server.ThreadingHTTPServer(("127.0.0.1", a.listen), make_handler(a.upstream.rstrip("/"), a.log)).serve_forever()


if __name__ == "__main__":
    main()
