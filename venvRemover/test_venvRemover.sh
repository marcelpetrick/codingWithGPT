#!/bin/zsh
# Test venvRemover.sh in a temporary directory. Set TMPDIR to select its parent.

# The expected total size has a decimal point.
export LC_ALL=C.UTF-8

script="${0:A:h}/venvRemover.sh"
tmp=$(mktemp -d) || exit 1
trap 'rm -rf -- "$tmp"' EXIT

fail() {
  print -r -- "FAIL: $1" >&2
  exit 1
}

newline_dir=$'root/new\nline'
mkdir -p "$tmp/root/my proj/.venv/lib" "$tmp/$newline_dir/.venv" "$tmp/root/plain/.venv" "$tmp/empty"
# An old version split "root/my proj/.venv" and then deleted these two paths.
mkdir -p "$tmp/root/my" "$tmp/proj/.venv"
head -c 2097152 /dev/zero > "$tmp/root/my proj/.venv/lib/data"
cd "$tmp" || exit 1

print n | "$script" root >/dev/null || fail "answer n: exit code"
[[ -d "root/my proj/.venv" && -d root/plain/.venv ]] || fail "answer n deleted something"

out=$(print y | "$script" root) || fail "answer y: exit code"
[[ $(grep -c 'Deleted: ' <<< "$out") -eq 3 ]] || fail "expected 3 deletions"
[[ "$out" == *"Total size to be deleted: 2."*M* ]] || fail "total size"
[[ ! -e "root/my proj/.venv" && ! -e "$newline_dir/.venv" && ! -e root/plain/.venv ]] || fail "a .venv is left"
[[ -d "root/my proj" && -d root/my && -d proj/.venv ]] || fail "a wrong directory was deleted"

[[ $("$script" empty </dev/null) == *"No .venv directories found."* ]] || fail "empty directory"
"$script" missing </dev/null >/dev/null 2>&1
[[ $? -eq 2 ]] || fail "missing path: exit code"

echo "All tests passed."
