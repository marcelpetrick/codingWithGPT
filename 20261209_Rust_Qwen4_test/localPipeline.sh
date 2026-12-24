#!/usr/bin/env bash
# localPipeline.sh: the full quality gate. CI runs exactly this script.
# Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Usage:  ./localPipeline.sh     run all stages, stop at the first failure
# Stages: fmt · clippy (deny warnings) · tests with coverage gates (lines >=
#         99%, functions >= 95%, branches >= 85%, see DEF-001) · license
#         headers · CLI smoke · cargo audit
# Needs:  Rust 1.100.1 (pinned in rust-toolchain.toml), cargo-llvm-cov, cargo-audit.
#         It needs no GPU and no terminal: the tests use fake sources.
# Exit:   0 all green; 1 a stage failed (the summary names it).
set -uo pipefail
cd "$(dirname "$0")"

declare -a SUMMARY=()

stage() {  # stage <name> <command...>
  local name=$1; shift
  printf '\n=== %s ===\n' "$name"
  local start=$SECONDS
  if "$@"; then
    SUMMARY+=("ok    $name ($((SECONDS - start)) s)")
  else
    SUMMARY+=("FAIL  $name")
    print_summary
    exit 1
  fi
}

print_summary() {
  printf '\n=== summary ===\n'
  printf '%s\n' "${SUMMARY[@]}"
}

fmt()    { cargo fmt --check; }
clippy() { cargo clippy --all-targets -- -D warnings; }

coverage() {
  # Gates: lines >= 99%, functions >= 95%, branches >= 85% (pinned floor).
  # The branch floor is not 99%: 13 branch directions read real hardware (the
  # sysinfo GPU list, thermal sensors, the battery, the /proc guards) and CI
  # runners have none of it, so those directions can never be taken there. The
  # owner approved pinning the floor on 2026-12-10; see docs/maintenance-
  # deferrals.md DEF-001. cargo-llvm-cov rejects --json together with --html,
  # so the HTML report is generated from the same data with `report`. A failed
  # run must fail the stage; never gate on a stale coverage.json.
  rm -f target/coverage.json
  RUSTC_BOOTSTRAP=1 cargo llvm-cov --branch --show-missing-lines --json --output-path target/coverage.json --quiet || return 1
  cargo llvm-cov report --branch --html --output-dir htmlcov --quiet || return 1
  python3 - <<'EOF'
import json, sys
data = json.load(open("target/coverage.json"))["data"][0]["totals"]
lines = data["lines"]["percent"]
funcs = data["functions"]["percent"]
branches = data["branches"]["percent"]
print(f"lines {lines:.2f}%  functions {funcs:.2f}%  branches {branches:.2f}%")
sys.exit(0 if lines >= 99.0 and funcs >= 95.0 and branches >= 85.0 else 1)
EOF
}

headers() {
  local missing
  missing=$( { git ls-files --cached -- . ; git ls-files --others --exclude-standard -- . ; } \
    | sort -u | grep -E '\.(rs|sh)$' \
    | xargs -r grep -L 'SPDX-License-Identifier: GPL-3.0-or-later' || true)
  if [ -n "$missing" ]; then
    echo "missing license header:"
    echo "$missing"
    return 1
  fi
}

smoke() {
  cargo build --quiet || return 1
  ./target/debug/rstop --version || return 1
  ./target/debug/rstop --help || return 1
  ./target/debug/rstop --selftest || return 1
  # The completion file is zsh code: a syntax error there breaks TAB in every
  # shell. Parse it when zsh is present (CI has it).
  if command -v zsh >/dev/null 2>&1; then
    zsh -n packaging/zsh/_rstop
  fi
}

audit() { cargo audit; }

stage "fmt"              fmt
stage "clippy"           clippy
stage "coverage"         coverage
stage "license headers"  headers
stage "cli smoke"        smoke
stage "cargo audit"      audit
print_summary