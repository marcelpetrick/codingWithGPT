import json

import v7profile as prof

TAG = "qwen4:35b-a3b-q4km-ctx200k-agentic"


def fake(ps_models, chat=None):
    seen = []

    def call(host, path, body=None):
        seen.append((path, body))
        if path == "/api/version":
            return json.dumps({"version": "0.40.21"})
        if path == "/api/chat":
            return json.dumps(chat or {"message": {"thinking": "hm", "tool_calls": [
                {"function": {"name": "write_file", "arguments": {"path": "hello.py", "content": "x"}}}]},
                "eval_count": 50, "eval_duration": 1e9})
        if path == "/api/ps":
            return json.dumps({"models": ps_models})
        raise AssertionError(path)
    return call, seen


def test_profile_ok(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(prof, "OUT", tmp_path / "r" / "profile.json")
    call, seen = fake([{"name": TAG, "size": 30, "size_vram": 30, "context_length": 200000}])
    monkeypatch.setattr(prof.save, "__defaults__", (prof.OUT,))
    assert prof.main(["--host", "http://h:1/", TAG], call) == 0
    data = json.loads(prof.OUT.read_text())[TAG]
    assert data["residency"] == "resident" and data["tools"] == ["write_file"] and data["ollama"] == "0.40.21"
    assert data["thinking_chars"] == 2 and data["gen_tps"] == 50.0 and data["context_length"] == 200000
    chat = [b for p, b in seen if p == "/api/chat"][0]
    assert chat["think"] is True and chat["tools"][0]["function"]["name"] == "write_file"
    prof.save("other", {"a": 1}, prof.OUT)          # a second tag is merged, not overwritten
    assert set(json.loads(prof.OUT.read_text())) == {TAG, "other"}


def test_profile_bad_read_writes_nothing(tmp_path, monkeypatch, capsys):
    out = tmp_path / "profile.json"
    monkeypatch.setattr(prof.save, "__defaults__", (out,))

    def dead(host, path, body=None):
        raise OSError("connection refused")
    assert prof.main([TAG], dead) == 3
    assert not out.exists()
    call, _ = fake([])
    call_bad = lambda h, p, b=None: "" if p == "/api/ps" else call(h, p, b)   # noqa: E731
    assert prof.main([TAG], call_bad) == 3
    assert not out.exists()
    assert "PROFILE FAILED" in capsys.readouterr().err


def test_http(monkeypatch):
    class R:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def read(self):
            return b'{"ok":1}'
    got = {}

    def urlopen(req, timeout):
        got["url"], got["data"], got["t"] = req.full_url, req.data, timeout
        return R()
    monkeypatch.setattr(prof.urllib.request, "urlopen", urlopen)
    assert prof.http("http://h", "/api/x", {"a": 1}, timeout=5) == '{"ok":1}'
    assert got == {"url": "http://h/api/x", "data": b'{"a": 1}', "t": 5}
    prof.http("http://h", "/api/version")
    assert got["data"] is None
