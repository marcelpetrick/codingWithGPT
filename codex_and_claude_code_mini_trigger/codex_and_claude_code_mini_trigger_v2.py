#!/usr/bin/env python3
"""Run four small, persistent Claude Code and Codex requests in parallel."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import math
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

PROMPT = "What is 1+1? Reply with only the digit. Do not use tools."
# Interactive Zsh loads the user's account wrappers. Pass arguments verbatim.
DISPATCH = """
harness=$1
shift
if [[ $harness == dcodex-dmo ]] && ! whence "$harness" >/dev/null; then
    harness=codex-dmo
fi
"$harness" "$@"
"""


def run(harness, arguments, timeout, quota_importer=None):
    started = time.monotonic()
    try:
        # Keep the wrapper and its CLI in one group for timeout cleanup.
        with subprocess.Popen(
            ["zsh", "-ic", DISPATCH, "mini-trigger", harness, *arguments],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            encoding="utf-8",
            errors="replace",
            start_new_session=True,
        ) as process:
            try:
                output, _ = process.communicate(timeout=timeout)
                error = f"exit {process.returncode}" if process.returncode else ""
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                output, _ = process.communicate()
                error = f"timed out after {timeout:g}s"
    except OSError as exc:
        error, output = str(exc), ""

    elapsed = time.monotonic() - started
    if not error:
        quota_status = ""
        if quota_importer is not None:
            try:
                imported = subprocess.run(
                    [quota_importer, "--import-claude-quota", harness],
                    input=quota_events(output), text=True, capture_output=True, timeout=10,
                )
                quota_status = " · quota updated" if imported.returncode == 0 else (
                    " · quota unchanged (" + imported.stderr.strip() + ")"
                )
            except (OSError, subprocess.TimeoutExpired):
                quota_status = " · quota import unavailable"
        print(f"{harness}: {elapsed:.2f}s{quota_status}", flush=True)
        return True

    detail = output.strip() if quota_importer is None else stream_messages(output)
    print(f"{harness}: failed after {elapsed:.2f}s ({error})" + (f"\n{detail}" if detail else ""),
          file=sys.stderr, flush=True)
    return False


def stream_messages(output):
    """Reduce stream-json output to plain text lines and the final result message.

    Return the full output if it has neither.
    """
    messages = []
    for line in output.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            event = None
        if not isinstance(event, dict):
            messages.append(line)
        elif event.get("type") == "result":
            messages.append(str(event.get("result") or event.get("errors") or event.get("subtype")))
    return "\n".join(messages).strip() or output.strip()


def quota_events(output):
    events = []
    for line in output.splitlines():
        if '"rate_limit_event"' not in line:
            continue
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if isinstance(event, dict) and event.get("type") == "rate_limit_event":
            events.append(line)
    return "\n".join(events)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--timeout", type=float, default=120,
                        help="timeout per harness in seconds (default: 120)")
    parser.add_argument("--wait", action="store_true",
                        help="wait for Enter before closing the terminal")
    parser.add_argument("--tokenusage2", metavar="PATH",
                        help="tokenUsage2 executable for Claude quota capture")
    args = parser.parse_args()
    if not math.isfinite(args.timeout) or args.timeout <= 0:
        parser.error("--timeout must be a finite positive number")

    root = Path(__file__).resolve().parent
    sibling = root.parent.parent / "tokenUsage2" / ".venv" / "bin" / "tokenusage2"
    quota_importer = args.tokenusage2 or shutil.which("tokenusage2") or shutil.which(sibling)
    os.chdir(root)
    claude_model = os.environ.get("CLAUDE_TRIGGER_MODEL", "claude-haiku-5-5")
    codex_model = os.environ.get("CODEX_TRIGGER_MODEL", "gpt-6-luna")
    print(f"claude, claude-dmo: {claude_model}")
    print(f"codex, dcodex-dmo: {codex_model}")
    print(f"Prompt for all four: {PROMPT}", flush=True)

    claude = [
        "-p", "--model", claude_model,
        "--effort", "low", "--system-prompt", "Answer with one digit.",
        "--tools", "", "--disable-slash-commands",
        "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
        *(["--output-format", "stream-json", "--verbose"] if quota_importer else []),
        "--", PROMPT,
    ]
    codex = [
        "exec", "--skip-git-repo-check", "--sandbox", "read-only",
        "-m", codex_model,
        "-c", 'model_reasoning_effort="none"', "-c", "project_doc_max_bytes=0",
        "-c", "mcp_servers={}", "--", PROMPT,
    ]
    targets = [
        ("claude", claude, quota_importer), ("claude-dmo", claude, quota_importer),
        ("codex", codex, None), ("dcodex-dmo", codex, None),
    ]
    with ThreadPoolExecutor(max_workers=len(targets)) as pool:
        futures = [pool.submit(run, name, command, args.timeout, importer)
                   for name, command, importer in targets]
        results = [future.result() for future in as_completed(futures)]

    if args.wait and sys.stdin.isatty():
        try:
            input("Press Enter to close...")
        except EOFError:
            pass
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
