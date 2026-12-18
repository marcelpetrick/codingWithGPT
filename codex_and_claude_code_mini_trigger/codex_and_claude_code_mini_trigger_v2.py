#!/usr/bin/env python3
"""Run four small, persistent Claude Code and Codex requests in parallel."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import math
import os
from pathlib import Path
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


def run(harness, arguments, timeout):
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
        print(f"{harness}: {elapsed:.2f}s", flush=True)
        return True

    detail = output.strip() or "No CLI output."
    print(f"{harness}: failed after {elapsed:.2f}s ({error})\n{detail}",
          file=sys.stderr, flush=True)
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--timeout", type=float, default=120,
                        help="timeout per harness in seconds (default: 120)")
    parser.add_argument("--wait", action="store_true",
                        help="wait for Enter before closing the terminal")
    args = parser.parse_args()
    if not math.isfinite(args.timeout) or args.timeout <= 0:
        parser.error("--timeout must be a finite positive number")

    root = Path(__file__).resolve().parent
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
        "--", PROMPT,
    ]
    codex = [
        "exec", "--skip-git-repo-check", "--sandbox", "read-only",
        "-m", codex_model,
        "-c", 'model_reasoning_effort="none"', "-c", "project_doc_max_bytes=0",
        "-c", "mcp_servers={}", "--", PROMPT,
    ]
    targets = [
        ("claude", claude), ("claude-dmo", claude),
        ("codex", codex), ("dcodex-dmo", codex),
    ]
    with ThreadPoolExecutor(max_workers=len(targets)) as pool:
        futures = [pool.submit(run, name, command, args.timeout)
                   for name, command in targets]
        results = [future.result() for future in as_completed(futures)]

    if args.wait and sys.stdin.isatty():
        try:
            input("Press Enter to close...")
        except EOFError:
            pass
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
