#!/usr/bin/env bash
# b7-chain.sh: B7 of round v7b, after b6b-chain.sh (waits for its PID, requires B6b-DONE).
# 1. bake qwen4:35b-a3b-q4km-ctx327k-best from the MTP-off tag + every knob that passed its rule and T5 x16 >= 9/16
# 2. 100% GPU at 327680, needle at ~90% of the window, speed rows (speed_screen-style, 1 rep, base vs best)
# 3. if any knob was added: s15 arm q4b1209 (hard qtcpp shell, n=3, thinking on)
# Idempotent: markers results/done-v7b-b7-*.
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; V4="$HERE/../ollamaClaudeCode_v4_tielCoder"; cd "$HERE"
RES="$HERE/results"; LOG="$RES/v7b.log"; HOST=192.168.100.67; BASE=http://$HOST:11434
SRC=qwen4:35b-a3b-q4km-ctx327k-mtp0; BEST=qwen4:35b-a3b-q4km-ctx327k-best
export NO_PROXY="$HOST,127.0.0.1" no_proxy="$HOST,127.0.0.1" DISABLE_AUTOUPDATER=1
say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
stop () { say "B7 STOPPED: $1"; timeout 5 notify-send "v7b B7" "stopped: $1" 2>/dev/null; exit 3; }
WAIT="${1:-}"; [ -n "$WAIT" ] && while kill -0 "$WAIT" 2>/dev/null; do sleep 30; done
grep -qE '^\[[0-9 :-]+\] B6b-DONE$' "$LOG" || stop "B6b did not end with B6b-DONE"
[ "$(claude --version | cut -d' ' -f1)" = 2.1.337 ] || stop "client is not 2.1.337 (rule 5)"
"$V4/idle.sh" --host $HOST >>"$LOG" 2>&1 || stop "box busy"

# 1. the knobs: B6 winners whose T5 x16 >= 9/16, B6b single-card winner (resident at 327k and faster)
PARAMS="$(python3 - <<'PY'
import csv, json, re, statistics, speed_screen as s
p = {}
t5 = {}
for r in csv.reader(open("../ollamaClaudeCode_v4_tielCoder/results/gate-rerun.tsv"), delimiter="\t"):
    if len(r) > 2 and r[1] == "T5" and re.match(r"^\d+/16$", r[2]): t5[r[0]] = int(r[2].split("/")[0])
wins = [l.split("\t") for l in open("results/b6-winners.txt").read().split("\n") if l.endswith("WIN")]
nb = [int(k[2:]) for k, tag, _ in wins if k.startswith("nb") and t5.get(tag, 0) >= 9]
if nb: p["num_batch"] = max(nb)
if any(k == "mtp1" and t5.get(tag, 0) >= 9 for k, tag, _ in wins): p["draft_num_predict"] = 1
try:
    rows = list(csv.DictReader(open("results/gpu-screen.tsv"), delimiter="\t"))
    base = [float(r["gen_tps"]) for r in rows if r["variant"] == "split-327k" and r["status"] == "ok" and r["prompt"] != "pre16k"]
    for g in (0, 1):
        c = [float(r["gen_tps"]) for r in rows if r["variant"] == f"gpu{g}-320k" and r["status"] == "ok" and r["prompt"] != "pre16k"]
        if s.decide(base, c) and "main_gpu" not in p: p["main_gpu"] = g
except FileNotFoundError:
    pass
print(json.dumps(p))
PY
)" || stop "knob decision failed"
say "7. B7 knobs: $PARAMS"
echo "$PARAMS" >"$RES/b7-params.json"
if [ "$PARAMS" = "{}" ]; then
  say "7. no knob won: the best tag is $SRC; nothing to confirm"; say "B7-DONE best=$SRC"; exit 0
fi
if [ ! -f "$RES/done-v7b-b7-tag" ]; then
  curl -s -m 600 $BASE/api/create -d "{\"model\":\"$BEST\",\"from\":\"$SRC\",\"parameters\":$PARAMS,\"stream\":false}" | grep -q success || stop "could not create $BEST"
  date -Is >"$RES/done-v7b-b7-tag"
fi

# 2. residency, needle, speed
if [ ! -f "$RES/done-v7b-b7-check" ]; then
  python3 - "$BEST" <<'PY' >>"$LOG" 2>&1 || stop "best tag check failed (residency or speed)"
import json, sys, urllib.request, speed_screen as s
tag = sys.argv[1]
s.TAGS = {"base": (s.BASE_TAG, None), "best": (tag, None)}
s.OUT = "results/best-screen.tsv"
s.main(1)
import csv
rows = [r for r in csv.DictReader(open(s.OUT), delimiter="\t") if r["model"] == tag]
if not rows or any(r["prompt"] == "nofit" for r in rows):
    sys.exit("best tag %s is not 100%% GPU at 327680 (review_20261209 F2)" % tag)
PY
  NW="$(python3 -c 'import v7lib; print(v7lib.needle_words(327680))')"; NLOG="$RES/needle-best.log"
  "$V4/needle-v2.sh" --host $HOST --model "$BEST" --depths "$NW" >"$NLOG" 2>&1 || stop "needle failed"
  grep -qE ' PASS ' "$NLOG" || stop "needle on $BEST: no PASS at $NW words; read $NLOG"
  say "7. $BEST: 100% GPU at 327680, needle PASS at $NW words"
  date -Is >"$RES/done-v7b-b7-check"
fi

# 3. quality: thinking on, the three tasks where Qwen4 needs the most time
if [ ! -f "$RES/done-v7b-b7-s15" ]; then
  SLOG="$V4/results/s15-q4b1209.log"
  for pass in 1 2 3 4 5 6; do
    say "  s15 q4b1209 pass $pass"
    (cd "$V4" && ARM=q4b1209 RUNS=3 SKIP_PREPARE=1 MODELS_OVERRIDE="$BEST" S15_TASKS="hard qtcpp shell" ./s15-refresh.sh)
    last="$(grep -E 'STOPPED:|S15-REFRESH-DONE' "$SLOG" | tail -1)"
    case "$last" in
      *S15-REFRESH-DONE*) grep -qE "  $BEST (spilled|did not load|is left out)|void twice: $BEST " "$SLOG" && stop "s15 left $BEST out"; break ;;
      *"STOPPED: time budget"*) continue ;;
      *) stop "s15 q4b1209: $last" ;;
    esac
  done
  date -Is >"$RES/done-v7b-b7-s15"
fi
say "B7-DONE best=$BEST"; timeout 5 notify-send "v7b B7" "done" 2>/dev/null; true
