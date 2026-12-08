#!/usr/bin/env bash
# v7b-chain.sh: round v7b (ROUND_2026-12-07b.md), one sequential chain, idempotent.
# Each step sets results/done-v7b-<step>; a re-run skips what is done.
#
# 1. T5 x8 of the chosen MTP tag (rule 2; the standard gate, thinking disabled)
# 2. T5 x8 with thinking on: Qwen4 (chosen tag), control, KAT; a labelled side run, books nothing
# 3. smoke: the control, one session per new task (arm smoke7b): each must get a k/14 score
# 4. B3: s15 arm q4x1207, tasks lvgl shell qml, Qwen4 (chosen tag), control, KAT, n=3
# 4b. T5 x16 for depth 4 and the chosen tag (review V6); a drop below depth 4 stops before B4
# 5. B4: s15 arm q4n1207 through nothink_shim.py, Qwen4 thinking off, all six tasks, n=3
# After each step the result files are copied to ~/bench-backup-v7b/ (an arm was lost on 12-07).
#
# Usage: V7B_BEST=<tag> setsid nohup systemd-inhibit --what=sleep:idle ./v7b-chain.sh >/dev/null 2>&1 & disown
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; V4="$HERE/../ollamaClaudeCode_v4_tielCoder"
HOST="${V7_HOST:-192.168.100.67}"; PORT="${V7_PORT:-11434}"; BASE="http://$HOST:$PORT"
RES="${V7_RES:-$HERE/results}"; LOG="$RES/v7b.log"; mkdir -p "$RES"
BEST="${V7B_BEST:?set V7B_BEST to the tag chosen by rule 2}"
NOTHINK="${BEST%-*}-nothink"          # ...-mtp0 -> ...-nothink (same weights, window, MTP depth)
DEPTH4=qwen4:35b-a3b-q4km-ctx327k-agentic   # the v7 tag, MTP depth 4
CONTROL=qwen3.6:35b-a3b-q4_K_M-agentic; KAT=kat-coder-v2.5:q5km-ctx256k-agentic
SHIM_PORT=18081; BACKUP="$HOME/bench-backup-v7b"
export NO_PROXY="$HOST,127.0.0.1,${NO_PROXY:-}" no_proxy="$HOST,127.0.0.1,${no_proxy:-}" DISABLE_AUTOUPDATER=1

say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
note () { timeout 5 notify-send "v7b chain" "$1" 2>/dev/null || true; }
stop () { say "STOPPED: $1"; note "stopped: $1"; exit "${2:-3}"; }
api () { curl -s -m "$1" "$BASE$2" ${3:+-d "$3"}; }
version () { api 10 /api/version | python3 -c 'import sys,json;print(json.load(sys.stdin)["version"])' 2>/dev/null; }
exists () { api 10 /api/show "{\"name\":\"$1\"}" | grep -q '"modelfile"'; }
done_ () { [ -f "$RES/done-v7b-$1" ]; }
mark () { echo "$V0 $(date -Is)" >"$RES/done-v7b-$1"; backup; }
assert_v () { local v; v="$(version)"; [ -n "$v" ] || stop "server unreachable"; [ "$v" = "$V0" ] || stop "server moved $V0 -> $v" 4; }
idle () { "$V4/idle.sh" --host "$HOST" --port "$PORT" "$@" >>"$LOG" 2>&1 || stop "box is busy with a foreign model" 2; }
backup () {
  mkdir -p "$BACKUP"
  rsync -a "$RES/" "$BACKUP/v7-results/" 2>>"$LOG"
  rsync -a --include='*q4x1207*' --include='*q4n1207*' --include='*smoke7b*' --include='gate-rerun*' \
        --include='cc/' --exclude='*' "$V4/results/" "$BACKUP/v4-results/" 2>>"$LOG"
}
s15_arm () {  # s15_arm ARM "TASKS" "MODELS..." [S15_HOST S15_PORT]: passes until done, any left-out model stops
  local arm="$1" tasks="$2" models="$3" h="${4:-$HOST}" p="${5:-$PORT}" SLOG rc last T
  SLOG="$V4/results/s15-$arm.log"
  for pass in 1 2 3 4 5 6; do
    assert_v; say "  s15 $arm pass $pass"
    (cd "$V4" && ARM="$arm" RUNS=3 SKIP_PREPARE=1 MODELS_OVERRIDE="$models" S15_TASKS="$tasks" \
        S15_HOST="$h" S15_PORT="$p" ./s15-refresh.sh); rc=$?
    backup
    last="$(grep -E 'STOPPED:|S15-REFRESH-DONE' "$SLOG" | tail -1)"
    case "$last" in
      *S15-REFRESH-DONE*)
        for T in $models; do
          grep -E "  $T (spilled|did not load|is left out)|void twice: $T " "$SLOG" >/dev/null \
            && stop "s15 left $T out (spill? disk? another GPU user?); see $SLOG"
        done
        return 0 ;;
      *"STOPPED: time budget"*) continue ;;
      *) stop "s15 $arm exit $rc: $last" ;;
    esac
  done
  stop "s15 $arm not done after 6 passes"
}

V0="$(version)"; [ -n "$V0" ] || stop "server unreachable"
say "START v7b, Ollama $V0, $(claude --version 2>/dev/null | head -1), best tag $BEST"
exists "$BEST" || stop "no tag $BEST"
[ "$(df --output=avail -BG "$HOME" | tail -1 | tr -dc 0-9)" -ge 10 ] || stop "less than 10 GB free in /home"

# 1. rule 2: the chosen depth must keep T5 (>= 7/8, or not below the depth-4 value 6/8)
if ! done_ t5best; then
  assert_v; idle
  (cd "$V4" && python3 ./gate-rerun.py --host "$BASE" --n 8 --gate T5 "$BEST") >>"$LOG" 2>&1 || stop "T5 transport error on $BEST"
  s="$(grep -P "^\Q$BEST\E\tT5\t" "$V4/results/gate-rerun.tsv" | tail -1 | cut -f3)"; say "1. T5 $BEST: $s"
  [ "${s%%/*}" -ge 6 ] || stop "T5 of $BEST is $s, below the depth-4 value 6/8: rule 2 keeps depth 4"
  mark t5best
fi

# 2. labelled side run: T5 with thinking on (books nothing)
if ! done_ t5thinkon; then
  for M in "$BEST" "$CONTROL" "$KAT"; do
    assert_v
    (cd "$V4" && python3 ./gate-rerun.py --host "$BASE" --n 8 --gate T5 --thinking adaptive "$M") >>"$LOG" 2>&1 \
      || stop "T5 thinking-on transport error on $M"
    say "2. T5 thinking on $M: $(grep -P "^\Q$M\E\tT5\t" "$V4/results/gate-rerun-thinkon.tsv" | tail -1 | cut -f3)"
  done
  mark t5thinkon
fi

# 3. smoke: the harness must score every new task (a session that cannot build is our defect, not a model's)
if ! done_ smoke; then
  for F in lvgl shell qml; do
    assert_v
    (cd "$V4" && CC_ARM=smoke7b ./cc-session.sh --host "$HOST" --port "$PORT" --fixture "$F" --runs 1 "$CONTROL") >>"$LOG" 2>&1
    row="$(awk -F'\t' -v f="$F" '$4==f' "$V4/results/cc-session-smoke7b.tsv" | tail -1)"
    say "3. smoke $F: $(printf '%s' "$row" | cut -f7,8,9)"
    printf '%s' "$row" | cut -f8 | grep -qE '^[0-9]+/14$' || stop "smoke $F: no k/14 score; read the transcript"
  done
  # cc-session keeps the model 30 min; s15's idle check then waits for "someone else's model" (12-07 13:44)
  api 60 /api/generate "{\"model\":\"$CONTROL\",\"keep_alive\":0}" >/dev/null
  mark smoke
fi

# 4. B3: the new tasks, three models
if ! done_ b3; then
  say "4. B3 arm q4x1207"
  s15_arm q4x1207 "lvgl shell qml" "$BEST $CONTROL $KAT"
  say "4. B3 done"; mark b3
fi

# 4b. review V6: rule 2's T5 condition rested on one x8 run (6/8, then 4/8 in-arm). T5 x16 for both tags,
# same rule: MTP off stays if it is >= 14/16 or not below depth 4. Else stop before B4 (its tag comes from BEST).
if ! done_ t5x16; then
  for M in "$DEPTH4" "$BEST"; do
    assert_v; idle
    (cd "$V4" && python3 ./gate-rerun.py --host "$BASE" --n 16 --gate T5 "$M") >>"$LOG" 2>&1 || stop "T5 x16 transport error on $M"
  done
  d4="$(grep -P "^\Q$DEPTH4\E\tT5\t" "$V4/results/gate-rerun.tsv" | tail -1 | cut -f3)"
  b="$(grep -P "^\Q$BEST\E\tT5\t" "$V4/results/gate-rerun.tsv" | tail -1 | cut -f3)"
  say "4b. T5 x16: depth 4 $d4, $BEST $b"
  [ "${b%%/*}" -ge 14 ] || [ "${b%%/*}" -ge "${d4%%/*}" ] \
    || stop "T5 x16: $BEST $b is below depth 4 $d4; rule 2 keeps depth 4; owner decides before B4"
  mark t5x16
fi

# 5. B4: Qwen4 thinking off through the shim, all six tasks
if ! done_ b4; then
  assert_v
  if ! exists "$NOTHINK"; then
    api 300 /api/create "{\"model\":\"$NOTHINK\",\"from\":\"$BEST\",\"parameters\":{\"temperature\":0.7,\"top_p\":0.8,\"top_k\":20,\"min_p\":0,\"presence_penalty\":1.5},\"stream\":false}" \
      | grep -q success || stop "could not create $NOTHINK"
  fi
  SHLOG="$RES/nothink-shim-q4n1207.log"
  python3 "$HERE/nothink_shim.py" --listen "$SHIM_PORT" --upstream "$BASE" --log "$SHLOG" >>"$LOG" 2>&1 & SHIM=$!
  trap 'kill $SHIM 2>/dev/null' EXIT
  sleep 2; curl -s -m 10 "http://127.0.0.1:$SHIM_PORT/api/version" | grep -q version || stop "shim does not answer"
  say "5. B4 arm q4n1207 through the shim (pid $SHIM)"
  s15_arm q4n1207 "hard qtcpp gitlab lvgl shell qml" "$NOTHINK" 127.0.0.1 "$SHIM_PORT"
  kill $SHIM 2>/dev/null
  n="$(awk -F'\t' '$4==1' "$SHLOG" | wc -l)"; say "5. shim changed $n requests"
  [ "$n" -gt 0 ] || stop "the shim changed no request: B4 did not run with thinking off"
  say "5. B4 done"; mark b4
fi

say "V7B-CHAIN-DONE"; note "v7b chain done"
