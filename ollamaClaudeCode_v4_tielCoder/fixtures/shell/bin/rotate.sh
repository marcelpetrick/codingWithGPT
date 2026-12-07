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
KEEP=5
DRY=0
while getopts "n:dh" opt; do
  case $opt in
    n) KEEP=$OPTARG ;;
    d) DRY=1 ;;
    h) echo "Usage: rotate.sh [-n KEEP] [-m MAXGZ] [-d] [-h] DIR"; exit 0 ;;
    *) echo "rotate.sh: bad option"; exit 1 ;;
  esac
done
shift $((OPTIND - 1))
DIR=$1

if [ ! -d $DIR ]; then
  echo "rotate.sh: not a directory: $DIR"
  exit 1
fi

i=0
for f in $(ls -t $DIR/*.log); do
  i=$((i + 1))
  if [ $i -gt $KEEP ]; then
    echo "gzip $f"
    gzip "$f"
  fi
done
