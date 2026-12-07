#!/usr/bin/env bash
# 12-07: the control's round 3 was void twice at 11:22-11:24 because /home was full (another project's
# build), so Claude Code could not write its transcript. Run s15 for the control only (it skips valid
# runs), then the chain (step 6b needle at 90%, then the comparison and the report).
cd "$(dirname "$0")/.." || exit 1
LOG=results/v7.log
say () { echo "[$(date '+%m-%d %H:%M:%S')] rerun-control-r3: $*" >>"$LOG"; }
[ "$(df --output=avail -B1G /home | tail -1)" -ge 5 ] || { say "less than 5 GB free on /home; stop"; exit 1; }
say "s15 for qwen3.6 (round 3 only is missing)"
( cd ../ollamaClaudeCode_v4_tielCoder && ARM=q4w1204 RUNS=3 SKIP_PREPARE=1 MODELS_OVERRIDE="qwen3.6:35b-a3b-q4_K_M-agentic" ./s15-refresh.sh ) >>"$LOG" 2>&1
RC=$?
S=../ollamaClaudeCode_v4_tielCoder/results/s15-q4w1204.log
tail -3 "$S" | grep -q 'S15-REFRESH-DONE' || { say "s15 not DONE (rc $RC); stop"; exit 1; }
sed -n '/rerun-control-r3: s15/,$p' "$LOG" | grep -q 'void twice: qwen3.6' && { say "control void twice again; stop"; exit 1; }
say "s15 done; chain for the needle and the report"
exec ./v7-chain.sh
