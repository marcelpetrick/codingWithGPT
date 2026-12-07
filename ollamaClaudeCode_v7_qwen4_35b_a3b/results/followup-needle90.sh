#!/usr/bin/env bash
# Wait for the running chain (PID $1) to end. Restart it for step 6b only if it ended DONE.
cd "$(dirname "$0")/.." || exit 1
tail --pid="$1" -f /dev/null
if tail -3 results/v7.log | grep -q 'V7-CHAIN-DONE'; then
  echo "[$(date '+%m-%d %H:%M:%S')] follow-up: chain DONE, restart for step 6b (needle90)" >>results/v7.log
  exec systemd-inhibit --what=sleep:idle ./v7-chain.sh
else
  echo "[$(date '+%m-%d %H:%M:%S')] follow-up: chain did not end DONE, no restart" >>results/v7.log
fi
