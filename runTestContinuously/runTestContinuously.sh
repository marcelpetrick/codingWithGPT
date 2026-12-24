#!/bin/bash
# run with ./runTestContinuously.sh ./tst_name
# or full path

# Check if test executable is provided
if [ "$#" -ne 1 ]; then
    echo "Usage: $0 <test_executable>" >&2
    exit 1
fi

test_executable=$1
if ! command -v -- "$test_executable" >/dev/null; then
    echo "Error: '$test_executable' is not an executable." >&2
    exit 1
fi
run_counter=0

while true; do
    run_counter=$((run_counter + 1))
    output=$("$test_executable" 2>&1)
    status=$?
    totals=$(grep "^Totals:" <<<"$output")

    # Without a Totals line the test crashed or is not a Qt Test executable
    if [ -z "$totals" ]; then
        printf '%s\n' "$output"
        echo "Run #$run_counter: No 'Totals:' line found (exit status $status). Stopping the loop."
        exit 1
    fi
    echo "Run #$run_counter: $totals"

    # Any failed, skipped or blacklisted count above 0, or a failing exit status
    if [ "$status" -ne 0 ] || grep -qE ' [1-9][0-9]* (failed|skipped|blacklisted)' <<<"$totals"; then
        printf '%s\n' "$output"
        echo "Test failed, skipped, or blacklisted (exit status $status). Stopping the loop."
        exit 1
    fi
done
