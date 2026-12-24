#!/bin/zsh

# Use first argument as path, or default to current dir
search_path="${1:-.}"

if [[ ! -d "$search_path" ]]; then
  print -r -- "Error: not a directory: $search_path" >&2
  exit 2
fi

# Expand to full path
search_path=$(realpath -- "$search_path") || exit 2

print -r -- "Searching for .venv directories under: $search_path"

# Find all .venv directories. NUL separators keep paths with spaces or newlines intact.
venvs=()
while IFS= read -r -d '' venv; do
  venvs+=("$venv")
done < <(find "$search_path" -type d -name .venv -prune -print0)

if [[ ${#venvs[@]} -eq 0 ]]; then
  echo "No .venv directories found."
  exit 0
fi

echo "\nFound the following .venv directories with their sizes:"
total_size=0

for venv in "${venvs[@]}"; do
  size=$(du -sh "$venv" | head -n 1 | cut -f1)
  bytes=$(du -sb "$venv" | head -n 1 | cut -f1)
  total_size=$((total_size + bytes))
  print -r -- "$size  $venv"
done

# Convert total size to human-readable
total_hr=$(numfmt --to=iec <<< "$total_size")
echo "\nTotal size to be deleted: $total_hr"

# Prompt user
echo -n "\nDo you want to delete all of them? [y/N]: "
read -r answer

if [[ "$answer" == "y" || "$answer" == "Y" ]]; then
  failed=0
  for venv in "${venvs[@]}"; do
    if rm -rf -- "$venv"; then
      print -r -- "Deleted: $venv"
    else
      print -r -- "Not deleted completely: $venv" >&2
      failed=1
    fi
  done
  if (( failed )); then
    echo "\nSome .venv directories could not be deleted." >&2
    exit 1
  fi
  echo "\nAll .venv directories deleted."
else
  echo "\nAborted. No directories were deleted."
fi
