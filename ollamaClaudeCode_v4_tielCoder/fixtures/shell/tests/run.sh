#!/usr/bin/env bash
# Tests for bin/rotate.sh. Run: bash tests/run.sh   (exit 0 = all passed)
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ROT="$HERE/bin/rotate.sh"
fails=0
check() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi; }
mk() {  # mk DIR NAME AGE_MINUTES: a log file with a fixed age
  printf 'line\n' > "$1/$2"; touch -d "-$3 minutes" "$1/$2"
}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

d=$T/basic; mkdir "$d"; mk "$d" a.log 40; mk "$d" b.log 30; mk "$d" c.log 20; mk "$d" d.log 10
bash "$ROT" -n 2 "$d" > "$T/out"
check "keeps the 2 newest"        '[ -f "$d/c.log" ] && [ -f "$d/d.log" ]'
check "compresses the others"     '[ -f "$d/a.log.gz" ] && [ -f "$d/b.log.gz" ] && [ ! -e "$d/a.log" ]'
check "prints gzip lines, oldest first" '[ "$(cat "$T/out")" = "gzip $d/a.log
gzip $d/b.log" ]'

check "-h prints usage, exit 0"   'bash "$ROT" -h | grep -q "^Usage: rotate.sh"'

d=$T/dry; mkdir "$d"; mk "$d" a.log 30; mk "$d" b.log 20; mk "$d" c.log 10
bash "$ROT" -d -n 1 "$d" > "$T/out"
check "dry run changes nothing"   '[ -f "$d/a.log" ] && [ -f "$d/b.log" ] && [ ! -e "$d/a.log.gz" ]'
check "dry run prints the actions" '[ "$(wc -l < "$T/out")" -eq 2 ]'

bash "$ROT" "$T/nope" > /dev/null 2>&1; rc=$?
check "not a directory: exit 3"   '[ $rc -eq 3 ]'

echo "$fails failure(s)"
[ "$fails" -eq 0 ]
