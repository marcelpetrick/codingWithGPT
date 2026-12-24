#!/bin/bash
# Re-fetch install.sh and the amd64 archive listing (streams ~1.4 GB, writes only the listing), then rebuild.
# pipefail: a broken download must not replace the good listing with a partial one.
set -euo pipefail
cd "$(dirname "$0")"
trap 'rm -f install.sh.new contents.new' EXIT
tag=$(curl -fsSI --connect-timeout 30 --max-time 60 https://github.com/ollama/ollama/releases/latest | tr -d '\r' | sed -n 's#^[Ll]ocation: .*/tag/##p')
[ -n "$tag" ] || { echo "refresh.sh: cannot read the latest release tag" >&2; exit 1; }
curl -fsSL --connect-timeout 30 --max-time 120 https://ollama.com/install.sh -o install.sh.new
curl -fsSL --connect-timeout 30 --speed-limit 1000 --speed-time 60 https://ollama.com/download/ollama-linux-amd64.tar.zst | zstd -d | tar -tvf - > contents.new
# replace both only after both downloads worked
mv install.sh.new install.sh
mv contents.new ollama-linux-amd64.contents.txt
echo "$(date -u +%Y-%m-%d) (release $tag)" > FETCHED
python3 build.py
