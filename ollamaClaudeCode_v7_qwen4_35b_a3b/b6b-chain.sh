#!/usr/bin/env bash
# b6b-chain.sh: B6b after b6-chain.sh (waits for its PID, requires B6-DONE), then the live alias smoke.
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; cd "$HERE"; LOG="$HERE/results/v7b.log"
export NO_PROXY="192.168.100.67,127.0.0.1" no_proxy="192.168.100.67,127.0.0.1"
say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
stop () { say "B6b STOPPED: $1"; timeout 5 notify-send "v7b B6b" "stopped: $1" 2>/dev/null; exit 3; }
WAIT="${1:-}"; [ -n "$WAIT" ] && while kill -0 "$WAIT" 2>/dev/null; do sleep 30; done
grep -qE '^\[[0-9 :-]+\] B6-DONE$' "$LOG" || stop "B6 did not end with B6-DONE"
V4="$HERE/../ollamaClaudeCode_v4_tielCoder"; BASE=http://192.168.100.67:11434
[ "$(curl -s -m 10 $BASE/api/version | grep -o '0\.40\.21')" = 0.40.21 ] || stop "server unreachable or moved"
"$V4/idle.sh" --host 192.168.100.67 >>"$LOG" 2>&1 || stop "box busy"
if [ ! -f results/done-v7b-b6b ]; then
  say "6b. B6b single-card screen (main_gpu 0/1 at 327k/128k/64k vs split)"
  python3 gpu_screen.py 2 >>"$LOG" 2>&1 || stop "gpu screen failed; read $LOG"
  date -Is > results/done-v7b-b6b
fi
say "B6b-DONE"; timeout 5 notify-send "v7b B6b" "done" 2>/dev/null; true
