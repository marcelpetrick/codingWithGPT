#!/usr/bin/env bash
# c7-chain.sh: round v7c (plan.md). C3 smoke (control, rsini, 1 session, not booked), then C4 arm rs1209:
# Qwen4 -best, control, KAT on rsexpr rspool rsini, n=3, thinking on. Idempotent: markers results/done-v7c-*.
# Start: PATH=$HOME/bench-pin-claude-2.1.345:$PATH   (owner 12-11: newest client for new arms; rs1209 ran on 2.1.337)
# Old start: PATH=$HOME/bench-pin-claude-2.1.337:$PATH setsid nohup systemd-inhibit --what=sleep:idle --why=v7c ./c7-chain.sh >/dev/null 2>&1 &
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; V4="$HERE/../ollamaClaudeCode_v4_tielCoder"; cd "$HERE"
RES="$HERE/results"; LOG="$RES/v7c.log"; HOST=192.168.100.67; BASE=http://$HOST:11434
CONTROL=qwen3.6:35b-a3b-q4_K_M-agentic
# 16:37 deviation (plan.md): -best spills since ~16:33 (40.1 GB, 25.8 GB VRAM); -mtp0 fits (25.3 GB)
MODELS="qwen4:35b-a3b-q4km-ctx327k-mtp0 $CONTROL kat-coder-v2.5:q5km-ctx256k-agentic"
TASKS="rsexpr rspool rsini"
export NO_PROXY="$HOST,127.0.0.1" no_proxy="$HOST,127.0.0.1" DISABLE_AUTOUPDATER=1
say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
stop () { say "C7 STOPPED: $1"; timeout 5 notify-send "v7c" "stopped: $1" 2>/dev/null; exit 3; }
CLIENT="${BENCH_CLIENT:-2.1.345}"   # one client per arm (rule 5); a new client means a new arm, never pooled
[ "$(claude --version | cut -d' ' -f1)" = "$CLIENT" ] || stop "client is not $CLIENT (rule 5)"
[ "$(curl -s -m 10 $BASE/api/version | grep -o '0\.40\.21')" = 0.40.21 ] || stop "server unreachable or moved"
command -v cargo >/dev/null || stop "no cargo"
[ "$(df --output=avail -BG /home | tail -1 | tr -dc 0-9)" -ge 5 ] || stop "less than 5 GB free in /home"
"$V4/idle.sh" --host $HOST >>"$LOG" 2>&1 || stop "box busy"

# C3: smoke, one control session on rsini (books nothing in the arm)
if [ ! -f "$RES/done-v7c-smoke" ]; then
  say "C3. smoke: $CONTROL rsini (arm smoke7c)"
  (cd "$V4" && CC_ARM=smoke7c ./cc-session.sh --host $HOST --port 11434 --fixture rsini --runs 1 --first-run 1 \
      --timeout 600 --thinking on "$CONTROL") >>"$LOG" 2>&1 || stop "smoke session failed"
  row="$(tail -1 "$V4/results/cc-session-smoke7c.tsv")"
  printf '%s\n' "$row" | cut -f3,4,7,8,9 | tee -a "$LOG"
  printf '%s\n' "$row" | cut -f8 | grep -qE '^[0-9]+/14$' || stop "smoke: no hidden score; read $LOG"
  curl -s -m 30 $BASE/api/generate -d "{\"model\":\"$CONTROL\",\"keep_alive\":0}" >/dev/null   # our own model; idle.sh would wait 30 min
  sleep 10
  "$V4/idle.sh" --host $HOST >>"$LOG" 2>&1 || stop "control did not unload after the smoke"
  date -Is >"$RES/done-v7c-smoke"
fi

# C4: arm rs1209 (s15 stops at its time budget; a new pass resumes, valid runs are kept)
if [ ! -f "$RES/done-v7c-arm" ]; then
  SLOG="$V4/results/s15-rs1209.log"
  for pass in 1 2 3 4 5 6; do
    say "C4. s15 rs1209 pass $pass"
    (cd "$V4" && ARM=rs1209 RUNS=3 SKIP_PREPARE=1 MODELS_OVERRIDE="$MODELS" S15_TASKS="$TASKS" ./s15-refresh.sh) >>"$LOG" 2>&1
    last="$(grep -E 'STOPPED:|S15-REFRESH-DONE' "$SLOG" | tail -1)"
    case "$last" in
      *S15-REFRESH-DONE*) awk '/START arm/{buf=""} {buf=buf $0 "\n"} END{printf "%s", buf}' "$SLOG" | grep -qE "(spilled|did not load|is left out)|void twice" && stop "s15 left a model out; read $SLOG"; break ;;
      *"STOPPED: time budget"*) continue ;;
      *) stop "s15 rs1209: $last" ;;
    esac
  done
  date -Is >"$RES/done-v7c-arm"
fi
rsync -a "$RES/" "$HOME/bench-backup-v7b/v7-results/"; rsync -a "$V4/results/" "$HOME/bench-backup-v7b/v4-results/"
say "C7-DONE"; timeout 5 notify-send "v7c" "done" 2>/dev/null; true
