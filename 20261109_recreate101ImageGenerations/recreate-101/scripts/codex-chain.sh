#!/usr/bin/env bash
# Copyright (C) 2026 Marcel Petrick
# SPDX-License-Identifier: GPL-3.0-or-later
# Drive a host-tool run: one fresh `codex exec` session per generation.
# Usage: codex-chain.sh RUN_DIR
# Env: MAX_REFUSALS (3), CALL_TIMEOUT (600 s), COMMIT_CHECKPOINTS (1), REFUSAL_PAUSE (60 s),
#      LIMIT_PAUSE (900 s) and LIMIT_WAITS (24) for a Codex usage limit,
#      CODEX_IMAGES (~/.codex/generated_images), LOCK_WAIT (3 s between commit tries),
#      CHAIN_README (RUN_DIR/README.md, created if missing; it must have the checkpoint markers)
# Exit: 0 target reached, 2 refusal limit, 3 failure (the request stays pending for review), 4 usage limit too long.
set -euo pipefail
run_dir=$(realpath "${1:?RUN_DIR is required}")
here=$(dirname "$(realpath "$0")")
project=$(realpath "$here/../..")
host=(node "$here/host.mjs")
max_refusals=${MAX_REFUSALS:-3}
call_timeout=${CALL_TIMEOUT:-600}
images=${CODEX_IMAGES:-$HOME/.codex/generated_images}
readme=${CHAIN_README:-$run_dir/README.md}
refusal_pause=${REFUSAL_PAUSE:-60}
limit_pause=${LIMIT_PAUSE:-900}
limit_waits=${LIMIT_WAITS:-24}
waited=0
name=$(basename "$run_dir")
prompt=$(sed -n 's/^> //p' "$here/../SKILL.md" | head -n 1)
[[ -n $prompt ]] || { echo "No fixed prompt found in SKILL.md" >&2; exit 3; }

say() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
field() { node -e 'const s=JSON.parse(process.argv[1]);console.log(s[process.argv[2]])' "$1" "$2"; }

# Check the README before the first image call: a late failure would stop the chain at generation 10.
if [[ -z ${CHAIN_README:-} && ! -e $readme ]]; then
  printf '# %s\n\n<!-- checkpoints:start -->\n<!-- checkpoints:end -->\n' "$name" > "$readme"
fi
if ! grep -qF '<!-- checkpoints:start -->' "$readme" || ! grep -qF '<!-- checkpoints:end -->' "$readme"; then
  echo "No checkpoint markers in $readme" >&2; exit 3
fi

publish() {
  "${host[@]}" readme --run-dir "$run_dir" --readme "$readme" > /dev/null
  [[ ${COMMIT_CHECKPOINTS:-1} == 1 ]] || return 0
  # A busy index lock (another writer) must not end the driver: retry add and commit together.
  for _ in 1 2 3 4 5; do
    if git -C "$project" add -- "$run_dir" "$readme"; then
      if git -C "$project" diff --cached --quiet -- "$run_dir" "$readme"; then say "nothing to commit: $1"; return 0; fi
      if git -C "$project" commit -q -m "$1" -- "$run_dir" "$readme"; then say "committed: $1"; return 0; fi
    fi
    sleep "${LOCK_WAIT:-3}"
  done
  say "WARNING: commit failed after 5 tries: $1"
}

say "start: run $run_dir, refusal pause ${refusal_pause}s, max refusals $max_refusals, agent instruction v2 (no skills, verbatim, PROMPT_SENT)"
while :; do
  status=$("${host[@]}" status --run-dir "$run_dir")
  completed=$(field "$status" completed); target=$(field "$status" target)
  if [[ $(field "$status" pending) == true ]]; then say "STOP: a request is pending; reconcile it first"; exit 3; fi
  if (( completed >= target )); then publish "docs: complete $completed generations of the $name chain"; say "DONE: $completed / $target"; exit 0; fi
  refusals=$(field "$status" refusalsForNext)
  run_prompt=$(field "$status" prompt)
  [[ $run_prompt == null ]] && run_prompt=$prompt
  if (( refusals >= max_refusals )); then
    publish "docs: stop the $name chain after $refusals refusals at generation $((completed + 1))"
    say "STOP: $refusals refusals for generation $((completed + 1))"; exit 2
  fi

  input=$("${host[@]}" next --run-dir "$run_dir")
  n=$((completed + 1))
  work=$(mktemp -d -t recreate101.XXXXXX)
  cp -- "$input" "$work/input.png"
  say "gen $n: start (input $(basename "$input"), refusals so far $refusals)"
  rc=0
  timeout "$call_timeout" codex exec --skip-git-repo-check --ephemeral -s read-only -C "$work" --json -i "$work/input.png" -- \
    "Call the built-in image generation tool exactly once, directly. Do not open or read any skill file or other file. Use the attached image as the only input image. Pass the text between <prompt> and </prompt> to the tool exactly as written, without rewording, reformatting, structuring or additions: <prompt>$run_prompt</prompt> Do not run shell commands. Do not edit files. After the call, reply with exactly one line: PROMPT_SENT: followed by the exact prompt text you passed to the tool." \
    < /dev/null > "$work/events.jsonl" 2> "$work/stderr.txt" || rc=$?
  thread=$(node -e 'for(const l of require("fs").readFileSync(process.argv[1],"utf8").split("\n")){try{const e=JSON.parse(l);if(e.thread_id){console.log(e.thread_id);break;}}catch{}}' "$work/events.jsonl")
  usage=$(node -e 'let u="";for(const l of require("fs").readFileSync(process.argv[1],"utf8").split("\n")){try{const e=JSON.parse(l);if(e.type==="turn.completed")u=JSON.stringify(e.usage);}catch{}}console.log(u)' "$work/events.jsonl")
  mapfile -t pngs < <( [[ -n $thread && -d $images/$thread ]] && find "$images/$thread" -maxdepth 1 -name '*.png' | sort )
  mkdir -p "$run_dir/codex-events"
  gzip -c "$work/events.jsonl" > "$run_dir/codex-events/$(printf '%04d' "$n")-${thread:-nothread}.jsonl.gz"
  sent=$(node -e 'let t="";for(const l of require("fs").readFileSync(process.argv[1],"utf8").split("\n")){try{const e=JSON.parse(l);if(e.item?.type==="agent_message")t=e.item.text;}catch{}}const m=t.match(/PROMPT_SENT:\s*([\s\S]*)/);console.log(m?m[1].trim().replace(/\s+/g," "):"")' "$work/events.jsonl")
  extra=()
  [[ -n $sent ]] && extra+=(--prompt-sent "$sent")
  [[ -n $thread ]] && extra+=(--thread-id "$thread")
  [[ -n $usage ]] && extra+=(--agent-usage "$usage")

  if (( ${#pngs[@]} == 1 )); then
    (( rc == 0 )) || say "gen $n: codex exit $rc after the image call; the image is kept"
    waited=0
    "${host[@]}" accept --run-dir "$run_dir" --image "${pngs[0]}" "${extra[@]}" > /dev/null
    say "gen $n: accepted (thread $thread, usage $usage)"
    rm -rf -- "$work"
    if (( n % 10 == 0 )); then publish "docs: checkpoint $n generations of the $name chain"; fi
  elif (( ${#pngs[@]} == 0 )) && grep -q 'moderation_blocked' "$work/stderr.txt" "$work/events.jsonl"; then
    request=$(grep -ohE 'request ID [0-9a-f-]{36}' "$work/stderr.txt" "$work/events.jsonl" | head -n 1 | cut -d' ' -f3 || true)
    [[ -n $request ]] && extra+=(--request-id "$request")
    "${host[@]}" refuse --run-dir "$run_dir" --outcome moderation_blocked "${extra[@]}" > /dev/null
    say "gen $n: REFUSED (thread $thread, request ${request:-unknown}); evidence kept in $work"
    sleep "$refusal_pause"
  elif (( ${#pngs[@]} == 0 )) && grep -q 'usage limit' "$work/events.jsonl"; then
    "${host[@]}" cancel --run-dir "$run_dir" --reason "Codex usage limit before the image call (thread ${thread:-none})" > /dev/null
    waited=$((waited + 1))
    if (( waited > limit_waits )); then say "STOP gen $n: usage limit still active after $limit_waits waits"; exit 4; fi
    say "gen $n: USAGE LIMIT (wait $waited/$limit_waits, ${limit_pause}s): $(grep -oi 'try again at [^."]*' "$work/events.jsonl" | head -n 1)"
    rm -rf -- "$work"
    sleep "$limit_pause"
  else
    say "STOP gen $n: rc=$rc, ${#pngs[@]} images, thread '$thread'; evidence in $work; request left pending"
    exit 3
  fi
done
