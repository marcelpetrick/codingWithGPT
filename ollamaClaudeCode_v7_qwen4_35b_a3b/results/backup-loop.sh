#!/usr/bin/env bash
# 12-07: copy the round's result files outside the repo every 60 s (arm q4w1204 was deleted in the repo).
V4=/home/mpetrick/repos/codingWithGPT/ollamaClaudeCode_v4_tielCoder/results; V7=/home/mpetrick/repos/codingWithGPT/ollamaClaudeCode_v7_qwen4_35b_a3b/results
while true; do
  rsync -a "$V7/" /home/mpetrick/bench-backup-v7-q4w1207/v7/ 2>/dev/null
  rsync -a --include='*q4w1207*' --include='cc/' --include='tokrate.tsv' --include='overflow.tsv' --include='gate-rerun*' --include='needle-v2*' --exclude='*' "$V4/" /home/mpetrick/bench-backup-v7-q4w1207/v4/ 2>/dev/null
  sleep 60
done
