#!/usr/bin/env bash
# b6-chain.sh: B6 of round v7b, after v7b-chain.sh. Waits for the v7b chain to end (by PID),
# requires V7B-CHAIN-DONE, then runs the speed screen and T5 x16 for each winning tag.
# Idempotent: markers results/done-v7b-b6-*.  Usage: setsid nohup systemd-inhibit --what=sleep:idle ./b6-chain.sh WAIT_PID &
set -uo pipefail
HERE="$(dirname "$(readlink -f "$0")")"; V4="$HERE/../ollamaClaudeCode_v4_tielCoder"; cd "$HERE"
RES="$HERE/results"; LOG="$RES/v7b.log"; BASE=http://192.168.100.67:11434
export NO_PROXY="192.168.100.67,127.0.0.1" no_proxy="192.168.100.67,127.0.0.1"
say () { printf '[%s] %s\n' "$(date '+%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
stop () { say "B6 STOPPED: $1"; timeout 5 notify-send "v7b B6" "stopped: $1" 2>/dev/null; exit 3; }
WAIT="${1:-}"; [ -n "$WAIT" ] && while kill -0 "$WAIT" 2>/dev/null; do sleep 30; done
grep -qE '^\[[0-9 :-]+\] V7B-CHAIN-DONE$' "$LOG" || stop "v7b chain did not end with V7B-CHAIN-DONE"
[ "$(curl -s -m 10 $BASE/api/version | grep -o '0\.40\.21')" = 0.40.21 ] || stop "server unreachable or moved"
"$V4/idle.sh" --host 192.168.100.67 >>"$LOG" 2>&1 || stop "box busy"
if [ ! -f "$RES/done-v7b-b6-screen" ]; then
  say "6. B6 speed screen (base, nb1024, nb1536, nb2048, mtp1; 2 reps)"
  python3 speed_screen.py 2 >>"$LOG" 2>&1 || stop "speed screen failed; read $LOG"
  date -Is >"$RES/done-v7b-b6-screen"
fi
python3 - <<'PY' >"$RES/b6-winners.txt" || stop "decision failed"
import csv, statistics, speed_screen as s
rows = list(csv.DictReader(open("results/speed-screen.tsv"), delimiter="\t"))
def v(knob, col, pre):
    return [float(r[col]) for r in rows if r["knob"] == knob and r["prompt"] != "nofit" and r["prompt"].startswith("pre") == pre]
for k in ("nb1024", "nb1536", "nb2048", "mtp1"):
    pre_ok = s.decide(v("base", "prefill_tps", True), v(k, "prefill_tps", True))
    gen_ok = s.decide(v("base", "gen_tps", False), v(k, "gen_tps", False))
    if not v(k, "gen_tps", False): print(k, s.TAGS[k][0], "nofit", sep="\t"); continue
    gen_held = statistics.median(v(k, "gen_tps", False)) >= 0.95 * statistics.median(v("base", "gen_tps", False))
    win = (pre_ok and gen_held) if k.startswith("nb") else gen_ok
    print(k, s.TAGS[k][0], "WIN" if win else "no", sep="\t")
PY
say "6. B6 decision: $(tr '\n' ' ' <"$RES/b6-winners.txt")"
while IFS=$'\t' read -r K TAG W; do
  [ "$W" = WIN ] || continue
  [ -f "$RES/done-v7b-b6-t5-$K" ] && continue
  (cd "$V4" && python3 ./gate-rerun.py --host "$BASE" --n 16 --gate T5 "$TAG") >>"$LOG" 2>&1 || stop "T5 transport error on $TAG"
  say "6. B6 T5 x16 $TAG: $(grep -P "^\Q$TAG\E\tT5\t" "$V4/results/gate-rerun.tsv" | tail -1 | cut -f3)"
  date -Is >"$RES/done-v7b-b6-t5-$K"
done <"$RES/b6-winners.txt"
say "B6-DONE"; timeout 5 notify-send "v7b B6" "done" 2>/dev/null; true
