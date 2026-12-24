# Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
"""Integration: the real urllib transport against a local server (REQ-SEC-1, REQ-COL-6)."""

import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest

from mrreview.http import HttpError, TransportError, UrllibTransport, request_with_retry

SEEN: list[dict[str, str]] = []


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        SEEN.append({k.lower(): v for k, v in self.headers.items()})
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/target")
            self.end_headers()
            return
        self.send_response(502 if self.path == "/truncated-502" else 200)
        if self.path.startswith("/truncated"):
            self.send_header("Content-Length", "99")
        self.end_headers()
        self.wfile.write(b"ok")

    def log_message(self, format: str, *args: Any) -> None:
        return


@pytest.fixture
def url() -> Iterator[str]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}"
    server.shutdown()
    server.server_close()


def test_redirect_is_refused_and_token_not_forwarded(url: str) -> None:
    SEEN.clear()
    with pytest.raises(HttpError, match="redirects are refused"):
        request_with_retry(
            UrllibTransport(),
            "GET",
            url + "/redirect",
            {"PRIVATE-TOKEN": "t"},
            timeout=5,
            max_retries=0,
            backoff_base=0,
        )
    assert len(SEEN) == 1


def test_plain_get(url: str) -> None:
    resp = UrllibTransport().request("GET", url + "/x", {}, None, 5)
    assert resp.status == 200
    assert resp.body == b"ok"


def test_truncated_body_is_a_transport_error(url: str) -> None:
    with pytest.raises(TransportError, match="IncompleteRead"):
        UrllibTransport().request("GET", url + "/truncated", {}, None, 5)


def test_truncated_error_body_is_retried_by_status(url: str) -> None:
    resp = UrllibTransport().request("GET", url + "/truncated-502", {}, None, 5)
    assert (resp.status, resp.body) == (502, b"")
    SEEN.clear()
    with pytest.raises(HttpError, match="HTTP 502"):
        request_with_retry(
            UrllibTransport(),
            "GET",
            url + "/truncated-502",
            {},
            timeout=5,
            max_retries=1,
            backoff_base=0,
        )
    assert len(SEEN) == 2
