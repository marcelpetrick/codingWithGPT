# SPDX-License-Identifier: GPL-3.0-or-later
"""Show the status of local Claude and Codex agents on a Cleware light."""

import argparse
import fcntl
import json
import os
import signal
import subprocess
import sys
import time
from enum import StrEnum
from pathlib import Path

from websockets.exceptions import WebSocketException
from websockets.sync.client import unix_connect

from traffic_light import find_device, set_lights

__version__ = "0.3.1"
POLL_SECONDS = 5
# Yellow blinks at 1 Hz between scans, so a question stays visible.
BLINK_SECONDS = 0.5
QUOTA_SECONDS = 60
# A cold CLI start after login can take several seconds.
CLAUDE_TIMEOUT_SECONDS = 10
CODEX_QUOTA_MAX_AGE = 300
CLAUDE_QUOTA_MAX_AGE = 300
READ_ERRORS = (
    OSError,
    ValueError,
    KeyError,
    TypeError,
    subprocess.SubprocessError,
    WebSocketException,
)


class State(StrEnum):
    BLOCKED = "blocked"
    WAITING = "waiting"
    RUNNING = "running"
    IDLE = "idle"
    UNKNOWN = "unavailable"


def color_for(states):
    """Return the light label. A waiting agent adds yellow beside red."""
    states = set(states)
    if State.BLOCKED in states:
        return "red+yellow" if State.WAITING in states else "red"
    if State.WAITING in states:
        return "yellow"
    if State.UNKNOWN in states:
        return "off"
    if State.RUNNING in states:
        return "green"
    return "off"


def claude_state(row):
    state, status = row.get("state"), row.get("status")
    if state == "failed":
        return State.BLOCKED
    if status == "waiting":
        return State.WAITING
    if state == "blocked":
        return State.BLOCKED
    if state == "working" or status == "busy":
        return State.RUNNING
    if state in {"done", "stopped"} or status in {"idle", "shell"}:
        return State.IDLE
    return State.UNKNOWN


def codex_state(status, goal, subagent=False):
    """Map one Codex thread to a state.

    A failed sub-agent stays loaded in systemError. Its parent thread handles
    the failure, so the sub-agent counts as idle and does not block.
    """
    if not isinstance(status, dict):
        raise ValueError("Invalid Codex thread status")
    kind = status.get("type")
    if kind == "systemError" and subagent:
        kind = "idle"
    if kind == "systemError" or goal.get("status") in {
        "blocked",
        "budgetLimited",
        "usageLimited",
    }:
        return State.BLOCKED
    if kind == "active":
        if set(status.get("activeFlags", [])) & {
            "waitingOnApproval",
            "waitingOnUserInput",
        }:
            return State.WAITING
        return State.RUNNING
    return State.IDLE if kind in {"idle", "notLoaded"} else State.UNKNOWN


def is_subagent(thread):
    return (
        thread.get("threadSource") == "subagent"
        or thread.get("parentThreadId") is not None
    )


def exhausted(used, resets_at, now):
    return (
        type(used) in {int, float}
        and used >= 100
        and type(resets_at) in {int, float}
        and resets_at > now
    )


def claude_quota(root, now):
    try:
        cache = json.loads(
            (root / "abtop-rate-limits.json").read_text(encoding="utf-8")
        )
        age = now - cache["updated_at"]
        return 0 <= age <= CLAUDE_QUOTA_MAX_AGE and any(
            exhausted(window.get("used_percentage"), window.get("resets_at"), now)
            for name in ("five_hour", "seven_day")
            if isinstance(window := cache.get(name), dict)
        )
    except OSError, ValueError, KeyError, TypeError:
        return False


def claude_status(root, now):
    result = subprocess.run(
        ["claude", "agents", "--json"],
        env={**os.environ, "CLAUDE_CONFIG_DIR": str(root)},
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        encoding="utf-8",
        timeout=CLAUDE_TIMEOUT_SECONDS,
        check=True,
    )
    rows = json.loads(result.stdout)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ValueError("Invalid Claude status")
    states = [claude_state(row) for row in rows]
    if states and claude_quota(root, now):
        states.append(State.BLOCKED)
    return states


class CodexSource:
    def __init__(self, path):
        self.path = path
        self.next_quota = 0
        self.quota_expires = 0
        self.quota = {}

    def status(self, now):
        scan_deadline = time.monotonic() + 8
        try:
            client = unix_connect(
                str(self.path), uri="ws://localhost/", open_timeout=2, close_timeout=0.2
            )
        except FileNotFoundError, ConnectionRefusedError:
            # No App Server listens for this profile, so it has no loaded threads.
            return []
        with client as connection:
            request_id = 0

            def rpc(method, **params):
                nonlocal request_id
                request_id += 1
                connection.send(
                    json.dumps({"method": method, "id": request_id, "params": params})
                )
                deadline = min(time.monotonic() + 3, scan_deadline)
                while (remaining := deadline - time.monotonic()) > 0:
                    response = json.loads(connection.recv(timeout=remaining))
                    if not isinstance(response, dict):
                        raise ValueError("Invalid Codex response object")
                    if response.get("id") != request_id:
                        continue
                    if not isinstance(result := response.get("result"), dict):
                        raise ValueError(f"Codex request failed: {method}")
                    return result
                raise TimeoutError("Codex response timed out")

            rpc(
                "initialize",
                clientInfo={"name": "cleware_status_light", "version": __version__},
            )
            connection.send('{"method":"initialized"}')
            states = []
            params = {}
            seen = set()
            while True:
                try:
                    page = rpc("thread/loaded/list", **params)
                    thread_ids = page["data"]
                    if not isinstance(thread_ids, list) or any(
                        not isinstance(thread_id, str) for thread_id in thread_ids
                    ):
                        raise ValueError("Invalid Codex thread list")
                except READ_ERRORS:
                    states.append(State.UNKNOWN)
                    break

                for thread_id in thread_ids:
                    try:
                        thread = rpc(
                            "thread/read", threadId=thread_id, includeTurns=False
                        )["thread"]
                        try:
                            goal = rpc("thread/goal/get", threadId=thread_id).get(
                                "goal"
                            )
                        except READ_ERRORS:
                            goal = None
                        states.append(
                            codex_state(
                                thread["status"],
                                goal if isinstance(goal, dict) else {},
                                is_subagent(thread),
                            )
                        )
                    except READ_ERRORS:
                        states.append(State.UNKNOWN)

                cursor = page.get("nextCursor")
                if cursor is None or cursor == "":
                    break
                if not isinstance(cursor, str) or cursor in seen:
                    states.append(State.UNKNOWN)
                    break
                seen.add(cursor)
                params = {"cursor": cursor}

            if states and now >= self.next_quota:
                self.next_quota = now + QUOTA_SECONDS
                try:
                    self.quota = rpc("account/rateLimits/read")
                except READ_ERRORS:
                    pass
                else:
                    self.quota_expires = now + CODEX_QUOTA_MAX_AGE
            if states and now < self.quota_expires and codex_quota(self.quota, now):
                states.append(State.BLOCKED)
            return states


def codex_quota(quota, now):
    if quota.get("ordinaryUsageAllowed") is False:
        return True
    limits = quota.get("rateLimits") or {}
    if not isinstance(limits, dict):
        return False
    if limits.get("spendControlReached") is True:
        return True
    return any(
        exhausted(window.get("usedPercent"), window.get("resetsAt"), now)
        for name in ("primary", "secondary")
        if isinstance(window := limits.get(name), dict)
    )


def read_profiles(home, codex, now):
    result = {}
    for name in ("claude", "claude-dmo", "codex", "codex-dmo"):
        root = home / f".{name}"
        if not root.is_dir():
            continue
        try:
            result[name] = (
                codex[name].status(now) if name in codex else claude_status(root, now)
            )
        except READ_ERRORS:
            result[name] = [State.UNKNOWN]
    return result


def show_color(color, port=None):
    with find_device(None, port).open("wb", buffering=0) as device:
        fcntl.flock(device, fcntl.LOCK_EX)
        set_lights(device, () if color == "off" else tuple(color.split("+")))


def blink(color, port):
    """Blink the yellow part of color until the next scan. Other colors stay on."""
    dark = color.removesuffix("yellow").removesuffix("+") or "off"
    steps = round(POLL_SECONDS / BLINK_SECONDS)
    for step in range(steps):
        time.sleep(BLINK_SECONDS)
        try:
            show_color(dark if step % 2 == 0 else color, port)
        except OSError:
            time.sleep(BLINK_SECONDS * (steps - step - 1))
            return


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    banner = f"Cleware agent monitor {__version__}"
    parser.add_argument("--version", action="version", version=banner)
    parser.add_argument("--usb-port", help="Linux USB port path, for example 3-2.1.4")
    parser.add_argument("--once", action="store_true", help="Check once and exit")
    parser.add_argument(
        "--dry-run", action="store_true", help="Print status without writing to USB"
    )
    args = parser.parse_args(argv)
    print(banner, flush=True)

    home = Path.home()
    codex = {
        name: CodexSource(home / f".{name}/app-server-control/app-server-control.sock")
        for name in ("codex", "codex-dmo")
    }
    previous = None
    last_usb_error = None
    attempted_output = False
    counts = dict.fromkeys(("red", "red+yellow", "yellow", "green", "off"), 0)
    last_shown = None
    count_label = "planned" if args.dry_run else "shown"
    try:
        while True:
            profiles = read_profiles(home, codex, time.time())
            color = color_for(state for states in profiles.values() for state in states)
            parts = [
                f"{name}={','.join(sorted(states)) or 'idle'}"
                for name, states in profiles.items()
            ]
            shown = color
            if not args.dry_run:
                attempted_output = True
                try:
                    show_color(color, args.usb_port)
                    last_usb_error = None
                except OSError as error:
                    shown = None
                    if args.once:
                        parser.exit(1, f"{error}\n")
                    if str(error) != last_usb_error:
                        print(error, file=sys.stderr, flush=True)
                        last_usb_error = str(error)
                    parts.append("usb=unavailable")

            if shown is not None and shown != last_shown:
                counts[shown] += 1
            last_shown = shown
            totals = ",".join(f"{key}:{value}" for key, value in counts.items())
            line = " ".join([color, *parts, f"{count_label}={totals}"])
            if line != previous:
                print(line, flush=True)
                previous = line
            if args.once:
                return
            if not args.dry_run and shown is not None and "yellow" in shown:
                blink(shown, args.usb_port)
            else:
                time.sleep(POLL_SECONDS)
    except KeyboardInterrupt:
        if attempted_output and not args.once:
            try:
                show_color("off", args.usb_port)
            except OSError as error:
                print(error, file=sys.stderr, flush=True)


def on_terminate(_signal, _frame):
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, on_terminate)
    main()
