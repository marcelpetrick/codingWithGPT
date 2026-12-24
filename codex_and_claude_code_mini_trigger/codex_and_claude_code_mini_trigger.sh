#!/bin/sh

set -u

SCRIPT_NAME=$(basename "$0")
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
DEFAULT_WORKDIR=$(dirname -- "$SCRIPT_DIR")
PROMPT="Return only the result of 1+1."
CLAUDE_SYSTEM_PROMPT="Answer with the result only."
CLAUDE_MODEL="${CLAUDE_TRIGGER_MODEL:-claude-haiku-4-5}"
CLAUDE_SESSION_PERSISTENCE="${CLAUDE_TRIGGER_SESSION_PERSISTENCE:-1}"
CODEX_MODEL="${CODEX_TRIGGER_MODEL:-gpt-5.4-mini}"
CODEX_REASONING_EFFORT="${CODEX_TRIGGER_REASONING_EFFORT:-low}"
VERBOSE=0
WAIT_ON_EXIT=0
TIMEOUT_SECONDS="${TRIGGER_TIMEOUT_SECONDS:-300}"
WORKDIR="$DEFAULT_WORKDIR"

print_help() {
  cat <<EOF
Usage: ${SCRIPT_NAME} [OPTIONS]

Run a minimal non-interactive 1+1 check with Claude Code and Codex.

The Claude Code call runs with the smallest practical context: a one-line
replacement system prompt, no tools, no skills, and no MCP servers.

Options:
  -h, --help           Show this help text and exit.
  -v, --verbose        Print commands, paths, and progress information.
      --wait           Wait for Enter before exiting.
      --workdir DIR    Directory to enter before running the checks.
                       Defaults to the parent of this script directory:
                       ${DEFAULT_WORKDIR}

Environment:
  CLAUDE_TRIGGER_MODEL
                       Claude Code model to use. Defaults to ${CLAUDE_MODEL},
                       the cheapest current Claude model.
  CLAUDE_TRIGGER_SESSION_PERSISTENCE
                       Write a Claude Code session record to disk (0 or 1).
                       Defaults to ${CLAUDE_SESSION_PERSISTENCE}. Keep this at 1 so external
                       monitors such as abtop can observe the run; set it to 0
                       to save one orchestration call at the cost of leaving
                       no trace on disk.
  CODEX_TRIGGER_MODEL
                       Codex model to use. Defaults to ${CODEX_MODEL}.
  CODEX_TRIGGER_REASONING_EFFORT
                       Codex reasoning effort. Defaults to ${CODEX_REASONING_EFFORT}.
  TRIGGER_TIMEOUT_SECONDS
                       Per-command timeout in seconds. Defaults to 300.

Examples:
  ./${SCRIPT_NAME}
  ./${SCRIPT_NAME} --verbose
  ./${SCRIPT_NAME} --verbose --wait
  ./${SCRIPT_NAME} --workdir "\$HOME/projects/example"
  CODEX_TRIGGER_MODEL=gpt-5.4-mini ./${SCRIPT_NAME}
EOF
}

log() {
  if [ "$VERBOSE" -eq 1 ]; then
    printf '%s\n' "$*"
  fi
}

fail() {
  printf '%s\n' "Error: $*" >&2
}

require_command() {
  command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    fail "required command not found: ${command_name}"
    return 1
  fi

  log "Using ${command_name}: $(command -v "$command_name")"
}

run_with_optional_timeout() {
  if command -v timeout >/dev/null 2>&1; then
    timeout "$TIMEOUT_SECONDS" "$@"
  else
    "$@"
  fi
}

extract_json_usage() {
  label="$1"
  # Do not reuse output_file: run_tool would then delete the wrong file.
  usage_file="$2"

  if ! command -v jq >/dev/null 2>&1; then
    printf '%s\n' "${label} token usage: jq not found; raw output shown above."
    return
  fi

  usage_summary=$(jq -r '
    [
      paths(scalars) as $path
      | ($path | map(tostring) | join(".")) as $key
      | select($key | test("(?i)(token|usage|cost|duration|elapsed)"))
      | "\($key)=\(getpath($path))"
    ]
    | unique
    | .[]
  ' "$usage_file" 2>/dev/null)

  if [ -n "$usage_summary" ]; then
    printf '%s\n' "${label} reported usage/statistics:"
    printf '%s\n' "$usage_summary" | sed 's/^/  /'
  else
    printf '%s\n' "${label} token usage: no machine-readable usage fields found in output."
  fi
}

# Print a single-line token/cost total for the run. Kept separate from the
# exhaustive field dump because that dump grows with every new usage field the
# tools report, and the one number worth watching gets lost in it.
print_totals() {
  # Distinct names: this runs inside run_tool, and POSIX shell functions share
  # globals, so reusing label/output_format here would clobber the caller's.
  totals_label="$1"
  totals_format="$2"
  totals_file="$3"

  if ! command -v jq >/dev/null 2>&1; then
    return
  fi

  case "$totals_format" in
    json)
      # Claude Code reports cache reads and cache writes separately from
      # input_tokens, so the total is the sum of all four counters.
      totals=$(jq -r '
        (.usage // {}) as $u
        | (($u.input_tokens // 0)
           + ($u.output_tokens // 0)
           + ($u.cache_read_input_tokens // 0)
           + ($u.cache_creation_input_tokens // 0)) as $total
        | "input=\($u.input_tokens // 0) output=\($u.output_tokens // 0) " +
          "cache_read=\($u.cache_read_input_tokens // 0) " +
          "cache_write=\($u.cache_creation_input_tokens // 0) " +
          "total=\($total) cost_usd=\(((.total_cost_usd // 0) * 1000000 | round) / 1000000)"
      ' "$totals_file" 2>/dev/null)
      ;;
    jsonl)
      # Codex counts cached tokens inside input_tokens, so adding them again
      # would double count; the total is input plus output only.
      totals=$(jq -rs '
        map(select(.type == "turn.completed" and .usage != null)) | last
        | if . == null then empty else
            (.usage) as $u
            | (($u.input_tokens // 0) + ($u.output_tokens // 0)) as $total
            | "input=\($u.input_tokens // 0) (cached=\($u.cached_input_tokens // 0)) " +
              "output=\($u.output_tokens // 0) " +
              "reasoning=\($u.reasoning_output_tokens // 0) total=\($total)"
          end
      ' "$totals_file" 2>/dev/null)
      ;;
    *)
      return
      ;;
  esac

  if [ -n "$totals" ]; then
    printf '%s\n' "${totals_label} totals: ${totals}"
  fi
}

run_tool() {
  label="$1"
  output_format="$2"
  shift
  shift

  output_file=$(mktemp "${TMPDIR:-/tmp}/trigger-tools.XXXXXX") || {
    fail "could not create temporary output file"
    return 2
  }

  start_epoch=$(date +%s)
  printf '\n%s\n' "=== ${label} ==="
  printf '%s\n' "Started at: $(date)"
  printf '%s\n' "Working directory: ${PWD}"
  printf '%s\n' "Timeout: ${TIMEOUT_SECONDS}s"
  log "Command: $*"

  run_with_optional_timeout "$@" >"$output_file" 2>&1
  status=$?
  end_epoch=$(date +%s)
  elapsed_seconds=$((end_epoch - start_epoch))

  printf '%s\n' "--- ${label} output ---"
  cat "$output_file"
  printf '%s\n' "--- ${label} summary ---"
  printf '%s\n' "Exit code: ${status}"
  printf '%s\n' "Wall clock: ${elapsed_seconds}s"

  if [ "$output_format" = "json" ]; then
    print_totals "$label" json "$output_file"
    extract_json_usage "$label" "$output_file"
  elif [ "$output_format" = "jsonl" ]; then
    jsonl_file="${output_file}.jsonl"
    grep '^[[:space:]]*{' "$output_file" >"$jsonl_file" 2>/dev/null || true
    print_totals "$label" jsonl "$jsonl_file"
    extract_json_usage "$label" "$jsonl_file"
    rm -f "$jsonl_file"
  fi

  rm -f "$output_file"
  return "$status"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help)
      print_help
      exit 0
      ;;
    -v|--verbose)
      VERBOSE=1
      shift
      ;;
    --wait)
      WAIT_ON_EXIT=1
      shift
      ;;
    --workdir)
      if [ "$#" -lt 2 ]; then
        fail "--workdir requires a directory argument"
        exit 2
      fi
      WORKDIR="$2"
      shift 2
      ;;
    --workdir=*)
      WORKDIR="${1#--workdir=}"
      shift
      ;;
    *)
      fail "unknown option: $1"
      printf '%s\n' "Run '${SCRIPT_NAME} --help' for usage." >&2
      exit 2
      ;;
  esac
done

if [ -z "$WORKDIR" ]; then
  fail "workdir must not be empty"
  exit 2
fi

if [ ! -d "$WORKDIR" ]; then
  fail "workdir does not exist: ${WORKDIR}"
  exit 2
fi

case "$TIMEOUT_SECONDS" in
  ''|*[!0-9]*)
    fail "TRIGGER_TIMEOUT_SECONDS must be a positive integer"
    exit 2
    ;;
esac

if [ "$TIMEOUT_SECONDS" -lt 1 ]; then
  fail "TRIGGER_TIMEOUT_SECONDS must be a positive integer"
  exit 2
fi

case "$CLAUDE_SESSION_PERSISTENCE" in
  0|1) ;;
  *)
    fail "CLAUDE_TRIGGER_SESSION_PERSISTENCE must be 0 or 1"
    exit 2
    ;;
esac

wait_for_enter() {
  printf '\n%s' "Press Enter to close..."
  read -r _unused_input || true
}

# A trap also covers the early exits, for example a missing command.
if [ "$WAIT_ON_EXIT" -eq 1 ]; then
  trap wait_for_enter EXIT
fi

# Option parsing is finished, so the positional parameters are free to reuse
# as the optional-argument list for the Claude Code invocation below.
if [ "$CLAUDE_SESSION_PERSISTENCE" -eq 0 ]; then
  set -- --no-session-persistence
else
  set --
fi

require_command sh || exit 127
require_command claude || exit 127
require_command codex || exit 127

printf '%s\n' "Trigger workdir: ${WORKDIR}"
printf '%s\n' "Claude Code model: ${CLAUDE_MODEL}"
printf '%s\n' "Codex model: ${CODEX_MODEL}"
printf '%s\n' "Codex reasoning effort: ${CODEX_REASONING_EFFORT}"
printf '%s\n' "Prompt: ${PROMPT}"

cd "$WORKDIR" || {
  fail "could not enter workdir: ${WORKDIR}"
  exit 2
}

overall_status=0

if run_tool "Claude Code" json claude -p --model "$CLAUDE_MODEL" --output-format json \
  --system-prompt "$CLAUDE_SYSTEM_PROMPT" \
  --tools "" \
  --disable-slash-commands \
  --strict-mcp-config --mcp-config '{"mcpServers":{}}' \
  "$@" \
  -- "$PROMPT"; then
  printf '%s\n' "Claude Code check completed."
else
  status=$?
  fail "Claude Code check failed with exit code ${status}"
  overall_status=1
fi

cd "$WORKDIR" || {
  fail "could not re-enter workdir: ${WORKDIR}"
  exit 2
}

if run_tool "Codex" jsonl codex exec -m "$CODEX_MODEL" -c "model_reasoning_effort=\"${CODEX_REASONING_EFFORT}\"" --json -C "$WORKDIR" "$PROMPT"; then
  printf '%s\n' "Codex check completed."
else
  status=$?
  fail "Codex check failed with exit code ${status}"
  overall_status=1
fi

exit "$overall_status"
