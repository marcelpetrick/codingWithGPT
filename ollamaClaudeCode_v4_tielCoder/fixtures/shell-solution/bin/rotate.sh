#!/usr/bin/env bash
# rotate.sh - keep the newest log files of a directory, compress the older ones,
# and optionally delete the oldest compressed ones.
#
# Usage: rotate.sh [-n KEEP] [-m MAXGZ] [-d] [-h] DIR
#   -n KEEP   keep the KEEP newest *.log files uncompressed (default 5)
#   -m MAXGZ  after compressing, keep at most MAXGZ *.log.gz files and delete the
#             oldest ones; files compressed in this run count too (default: no limit)
#   -d        dry run: print the actions, but change nothing
#   -h        print the usage line ("Usage: rotate.sh ...") to stdout and exit 0
# KEEP and MAXGZ are integers >= 0.
#
# Only regular files directly in DIR count, not files in subdirectories.
# File names can contain spaces. "Newer" means a later modification time.
# Every *.log file that is not among the KEEP newest is compressed with gzip
# (NAME.log becomes NAME.log.gz, gzip keeps the modification time).
#
# Each action prints one line to stdout, also in a dry run: "gzip PATH" or
# "delete PATH", where PATH is DIR/NAME with DIR as given on the command line.
# All gzip lines come first, oldest file first; then all delete lines, oldest first.
#
# Exit codes: 0 success; 2 usage error (unknown option, missing value, KEEP or
# MAXGZ not an integer >= 0, no DIR or more than one DIR); 3 DIR is not a directory.
# Error messages go to stderr and start with "rotate.sh: ".
set -euo pipefail

usage() { echo "Usage: rotate.sh [-n KEEP] [-m MAXGZ] [-d] [-h] DIR"; }
die() { echo "rotate.sh: $2" >&2; exit "$1"; }
count() { [[ $1 =~ ^[0-9]+$ ]] || die 2 "$2 must be an integer >= 0: $1"; echo $((10#$1)); }

keep=5 maxgz="" dry=0
while getopts ":n:m:dh" opt; do
  case $opt in
    n) keep=$(count "$OPTARG" KEEP) || exit 2 ;;
    m) maxgz=$(count "$OPTARG" MAXGZ) || exit 2 ;;
    d) dry=1 ;;
    h) usage; exit 0 ;;
    :) die 2 "option -$OPTARG needs a value" ;;
    *) die 2 "unknown option -$OPTARG" ;;
  esac
done
shift $((OPTIND - 1))
[ $# -eq 1 ] || die 2 "expected exactly one DIR"
dir=$1
[ -d "$dir" ] || die 3 "not a directory: $dir"

# "mtime<TAB>path" records, newest first, NUL-separated (names can hold any character).
newest_first() {
  find "$dir" -mindepth 1 -maxdepth 1 -type f -name "$1" -printf '%T@\t%p\0' | sort -z -t $'\t' -k1,1gr
}

mapfile -d '' logs < <(newest_first '*.log')
mapfile -d '' gzs < <(newest_first '*.log.gz')

old=("${logs[@]:keep}")
for ((i = ${#old[@]} - 1; i >= 0; i--)); do        # oldest first
  path=${old[i]#*$'\t'}
  echo "gzip $path"
  [ "$dry" -eq 1 ] || gzip -- "$path"
  gzs+=("${old[i]%%$'\t'*}"$'\t'"$path.gz")
done

if [ -n "$maxgz" ]; then
  mapfile -d '' gzs < <(printf '%s\0' "${gzs[@]}" | sort -z -t $'\t' -k1,1gr)
  extra=("${gzs[@]:maxgz}")
  for ((i = ${#extra[@]} - 1; i >= 0; i--)); do
    path=${extra[i]#*$'\t'}
    echo "delete $path"
    [ "$dry" -eq 1 ] || rm -f -- "$path"
  done
fi
