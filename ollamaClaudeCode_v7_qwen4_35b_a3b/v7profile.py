#!/usr/bin/env python3
"""v7profile.py -- one smoke profile of a loaded tag: tool call, thinking, speed, residency.

It sends one chat with one tool, thinking on (as Claude Code asks for it), and reads /api/ps.
The result goes into results/profile.json under the tag. An empty or failed read exits 3 and
writes nothing: a missing server is never a result.

Usage: v7profile.py [--host URL] TAG
"""
import argparse
import json
import sys
import urllib.request
from pathlib import Path

import v7lib

HERE = Path(__file__).resolve().parent
OUT = HERE / "results" / "profile.json"
TOOL = {"type": "function", "function": {
    "name": "write_file", "description": "Write text to a file.",
    "parameters": {"type": "object", "required": ["path", "content"], "properties": {
        "path": {"type": "string"}, "content": {"type": "string"}}}}}
PROMPT = "Create the file hello.py with a main() that prints 'hello'. Use the tool."


def http(host, path, body=None, timeout=900):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(host + path, data, {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode()


def profile(host, tag, call=http):
    version = json.loads(call(host, "/api/version"))["version"]
    reply = json.loads(call(host, "/api/chat", {
        "model": tag, "stream": False, "think": True, "tools": [TOOL],
        "messages": [{"role": "user", "content": PROMPT}], "options": {"num_predict": 4096}}))
    state, size, vram, ctx = v7lib.residency(call(host, "/api/ps"), tag)
    out = v7lib.assess_chat(reply)
    out.update({"ollama": version, "residency": state, "size": size, "size_vram": vram, "context_length": ctx})
    return out


def save(tag, result, path=OUT):
    path.parent.mkdir(exist_ok=True)
    data = json.loads(path.read_text()) if path.exists() else {}
    data[tag] = result
    path.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n")


def main(argv=None, call=http):
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="http://192.168.100.67:11434")
    ap.add_argument("tag")
    a = ap.parse_args(argv)
    try:
        r = profile(a.host.rstrip("/"), a.tag, call)
    except (OSError, ValueError, KeyError) as e:
        print("PROFILE FAILED: %s" % e, file=sys.stderr)
        return 3
    save(a.tag, r)
    print(json.dumps(r))
    return 0


if __name__ == "__main__":
    sys.exit(main())
