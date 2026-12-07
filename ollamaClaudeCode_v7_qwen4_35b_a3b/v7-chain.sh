#!/usr/bin/env bash
# v7-chain.sh -- round v7 (Qwen4-35B-A3B) from "box upgraded" to report.html, as one sequential chain.
#
# 1. wait until .67 runs Ollama >= 0.40.21 (polls every 5 min, up to 72 h), then 10 min to settle
# 2. pull qwen4:35b-a3b-q4_K_M
# 3. window ladder: bake each rung (1M down to 131072), load it, read /api/ps, then bisect in
#    32768 steps; the largest window at 100% GPU is MAX, and the benchmark uses MAX
# 4. profile: smoke (tool call, thinking, speed), tokrate, overflow, needle at MAX
# 5. s15 harness, arm q4w1207 (q4w1204 was deleted on 12-07), n=3: Qwen4, qwen3.6 control, KAT champion
# 6. make_report.py -> report.html, desktop note
#
# Idempotent: every step leaves a marker in results/ and a re-run skips it. Deletes nothing.
# After step 1 an unreachable server, an empty read or a version change stops the chain.
# Usage: setsid nohup systemd-inhibit --what=sleep:idle ./v7-chain.sh >/dev/null 2>&1 & disown
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; V4="$HERE/../ollamaClaudeCode_v4_tielCoder"
HOST="${V7_HOST:-192.168.100.67}"; PORT="${V7_PORT:-11434}"; BASE="http://$HOST:$PORT"; ARM=q4w1207
RES="${V7_RES:-$HERE/results}"; LOG="$RES/v7.log"; mkdir -p "$RES"   # V7_* only for test_chain.py
CONTROL=qwen3.6:35b-a3b-q4_K_M-agentic; KAT=kat-coder-v2.5:q5km-ctx256k-agentic
export NO_PROXY="$HOST,${NO_PROXY:-}" no_proxy="$HOST,${no_proxy:-}" DISABLE_AUTOUPDATER=1

say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
note () { timeout 5 notify-send "v7 chain" "$1" 2>/dev/null || true; }
stop () { say "STOPPED: $1"; note "stopped: $1"; exit "${2:-3}"; }
api () { curl -s -m "$1" "$BASE$2" ${3:+-d "$3"}; }
lib () { python3 "$HERE/v7lib.py" "$@"; }
version () { api 10 /api/version | python3 -c 'import sys,json;print(json.load(sys.stdin)["version"])' 2>/dev/null; }
exists () { api 10 /api/show "{\"name\":\"$1\"}" | grep -q '"modelfile"'; }
done_ () { [ -f "$RES/done-$1" ]; }
mark () { echo "$V0 $(date -Is)" >"$RES/done-$1"; }
assert_v () { local v; v="$(version)"; [ -n "$v" ] || stop "server unreachable"; [ "$v" = "$V0" ] || stop "server moved $V0 -> $v" 4; }
idle () { "$V4/idle.sh" --host "$HOST" --port "$PORT" "$@" >>"$LOG" 2>&1 || stop "box is busy with a foreign model" 2; }
unload () {  # ask Ollama to free TAG, then wait until /api/ps no longer lists it
  api 60 /api/generate "{\"model\":\"$1\",\"keep_alive\":0}" >/dev/null
  for _ in $(seq 60); do api 10 /api/ps | grep -q "\"$1\"" || return 0; sleep 2; done
  stop "$1 did not unload"
}

say "START $(claude --version 2>/dev/null | head -1)"

# 1. wait for the upgrade. Only here an unreachable server means "wait": the upgrade restarts it.
for i in $(seq 864); do
  v="$(version)"; [ -n "$v" ] && lib version-ok "$v" && break
  [ "$i" = 1 ] && say "1. waiting for Ollama >= 0.40.21 (now: ${v:-unreachable})"
  [ "$i" = 864 ] && stop "no upgrade after 72 h" 5
  sleep "${V7_POLL:-300}"
done
done_ upgraded || { say "1. upgrade seen ($v); 10 min to settle"; sleep "${V7_SETTLE:-600}"; }
V0="$(version)"; [ -n "$V0" ] && lib version-ok "$V0" || stop "version not stable after the upgrade"
done_ upgraded || { mark upgraded; note "Ollama $V0 on .67: chain starts"; }
say "1. Ollama $V0"

# 2. pull (a re-run resumes a partial pull)
if ! done_ pulled; then
  idle
  for try in 1 2 3; do
    exists qwen4:35b-a3b-q4_K_M && break
    say "2. pull qwen4:35b-a3b-q4_K_M, try $try"
    api 7200 /api/pull '{"name":"qwen4:35b-a3b-q4_K_M","stream":false}' | tail -c 300 >>"$LOG"; echo >>"$LOG"
  done
  exists qwen4:35b-a3b-q4_K_M || stop "pull failed (disk full? see the log)"
  mark pulled
fi

# 3. window ladder, largest first, to the first rung that is 100% on the GPU at the full window;
#    then bisect between that rung and the failing one above it, in 32768-token steps.
#    The benchmark uses the largest fitting window (owner, 12-04 13:10: "more context is better").
LAD="$RES/ladder.tsv"
try_ctx () {  # <ctx>: bake, load, read /api/ps, log, unload. Returns 0 only for a full fit.
  local ctx="$1" T r rc
  assert_v; T="$(lib tag "$ctx")"
  exists "$T" || api 600 /api/create "$(lib create-body "$ctx")" | grep -qE '"status": ?"success"' || stop "bake failed: $T"
  idle --mine "$T"
  api 1800 /api/generate "{\"model\":\"$T\",\"prompt\":\"hi\",\"stream\":false,\"options\":{\"num_predict\":1}}" >/dev/null
  r="$(api 10 /api/ps | lib residency "$T" "$ctx")"; rc=$?
  [ "$rc" = 3 ] && stop "empty read from /api/ps"
  set -- $r; printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$V0" "$ctx" "$T" "$1" "${2:-}" "${3:-}" "${4:-}" >>"$LAD"
  say "3. $T: $r"
  [ "$1" = absent ] || unload "$T"
  return "$rc"
}
if ! done_ ladder; then
  [ -s "$LAD" ] || printf 'ollama\tnum_ctx\ttag\tstate\tsize\tsize_vram\tcontext_length\n' >"$LAD"
  MAX=""; HI=""
  for ctx in $(lib ladder); do
    try_ctx "$ctx" && { MAX="$ctx"; break; }
    HI="$ctx"
  done
  [ -n "$MAX" ] || stop "Q4_K_M does not fit at 131072: no quant below Q4_K_M (owner's floor)"
  if [ -n "$HI" ]; then
    while P="$(lib probe "$MAX" "$HI")"; do
      if try_ctx "$P"; then MAX="$P"; else HI="$P"; fi
    done
  fi
  echo "$MAX" >"$RES/max_ctx"; mark ladder
fi
MAX="$(cat "$RES/max_ctx")"; MT="$(lib tag "$MAX")"
# Another program shares the GPU (12-04). Owner 12-07: it takes 1.2 GB and was present in the ladder,
# so the benchmark runs at the largest fit (HEADROOM = 0 in v7lib.py).
BCTX="$(lib bench-ctx "$MAX" <"$LAD")"; BT="$(lib tag "$BCTX")"
exists "$BT" || api 600 /api/create "$(lib create-body "$BCTX")" | grep -qE '"status": ?"success"' || stop "bake failed: $BT"
echo "$BT" >"$RES/bench_tag"
say "3. largest window at 100% GPU: $MAX; benchmark window $BCTX, tag $BT"
[ "${V7_STOP_AFTER:-}" = ladder ] && { say "V7-TEST-STOP"; exit 0; }

# 4. profile
if ! done_ profile; then
  for T in $(printf '%s\n' "$BT" "$MT" | sort -u); do
    assert_v; idle --mine "$BT" --mine "$MT"
    python3 "$HERE/v7profile.py" --host "$BASE" "$T" >>"$LOG" 2>&1 || stop "profile failed on $T"
    unload "$T"
  done
  for T in "$BT" "$CONTROL"; do   # the control too: its old tokrate rows are from 0.33.3; and it shows GPU sharing
    assert_v; idle --mine "$BT" --mine "$CONTROL"
    "$V4/tokrate.sh" --host "$HOST" "$T" >>"$LOG" 2>&1 || stop "tokrate failed on $T"
    unload "$T"
  done
  assert_v
  python3 "$V4/overflow-probe.py" --host "$BASE" "$MT" >>"$LOG" 2>&1 || stop "overflow probe failed"
  unload "$MT"; assert_v
  W="$(lib needle-words "$MAX")"   # ~90% of the window at Qwen4's measured 1.84 tokens per word (finding 6)
  "$V4/needle-v2.sh" --host "$HOST" --model "$MT" --depths "80000 $(( W / 2 )) $W" >>"$LOG" 2>&1 || stop "needle failed"
  unload "$MT"
  mark profile
  python3 "$HERE/make_report.py" >>"$LOG" 2>&1 || say "report failed (not fatal before the benchmark)"
fi

# 5. the benchmark, same arm, same client, same server state for all three
if ! done_ bench; then
  export ARM RUNS=3 SKIP_PREPARE=1 MODELS_OVERRIDE="$BT $CONTROL $KAT"
  SLOG="$V4/results/s15-$ARM.log"
  for pass in 1 2 3 4 5 6; do
    assert_v; say "5. s15 pass $pass"
    (cd "$V4" && ./s15-refresh.sh); rc=$?
    last="$(grep -E 'STOPPED:|S15-REFRESH-DONE' "$SLOG" | tail -1)"
    case "$last" in
      *S15-REFRESH-DONE*)
        # s15 leaves a spilled or failed model out and still reports DONE: that must not pass as a result
        # 12-07: the control was left out (disk full) and the chain went on. Any of the three stops it now.
        for T in "$BT" "$CONTROL" "$KAT"; do
          grep -E "  $T (spilled|did not load|is left out)|void twice: $T " "$SLOG" >/dev/null \
            && stop "s15 left $T out (spill? disk? another GPU user?); see $SLOG"
        done
        mark bench; break ;;
      *"STOPPED: time budget"*) continue ;;
      *) stop "s15 exit $rc: $last" ;;
    esac
  done
  done_ bench || stop "s15 not done after 6 passes"
fi

# 6. the control speed again: a drop against step 4 means the GPU was shared during the benchmark
if ! done_ after; then
  assert_v; idle --mine "$CONTROL"
  "$V4/tokrate.sh" --host "$HOST" "$CONTROL" >>"$LOG" 2>&1 || say "tokrate after the benchmark failed (not fatal)"
  unload "$CONTROL"; mark after
fi

# 6b. the needle at ~90% of the window (finding 6: the step-4 needle was sized past the window).
# needle-v2.sh exits 0 on an HTTP error, so its output is checked here.
if ! done_ needle90; then
  assert_v; idle --mine "$MT"
  NW="$(lib needle-words "$MAX")"; NLOG="$RES/needle90.log"
  "$V4/needle-v2.sh" --host "$HOST" --model "$MT" --depths "$NW" >"$NLOG" 2>&1 || stop "needle90 failed"
  cat "$NLOG" >>"$LOG"; unload "$MT"
  grep -qE ' PASS ' "$NLOG" || stop "needle90: no PASS at $NW words (see $NLOG); read it before believing it"
  mark needle90
fi

# 7. report
python3 "$V4/refresh-compare.py" --arm "$ARM" >"$RES/refresh-$ARM.md" 2>>"$LOG"
python3 "$HERE/make_report.py" >>"$LOG" 2>&1 || stop "report failed"
say "V7-CHAIN-DONE"; note "done: report.html"
