#!/usr/bin/env bash
# install.sh: install rstop for the current user. Idempotent: run it again any time.
# Copyright (C) 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Usage: ./install.sh [--prefix DIR]
# Steps: build the release binary, copy it to DIR/bin (default ~/.local/bin),
# copy the zsh completion and the desktop entry to DIR/share, and add the
# completion line for DIR to .zshrc once.
set -euo pipefail
CALLER=$PWD
cd "$(dirname "$0")"

PREFIX="$HOME/.local"
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) [ $# -ge 2 ] || { echo "--prefix needs a value" >&2; exit 2; }; PREFIX="$2"; shift 2 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
# A relative DIR belongs to the caller's directory, not to this one.
[[ $PREFIX == /* ]] || PREFIX="$CALLER/$PREFIX"

cargo build --release --quiet
install -Dm755 target/release/rstop "$PREFIX/bin/rstop"
install -Dm644 packaging/zsh/_rstop "$PREFIX/share/zsh/site-functions/_rstop"
install -Dm644 packaging/rstop.desktop "$PREFIX/share/applications/rstop.desktop"
update-desktop-database "$PREFIX/share/applications" 2>/dev/null || true

# Add the completion line to .zshrc once, behind a marker. Only when zsh is
# installed: another shell does not read .zshrc.
MARKER="# rstop zsh completion"
if [ "$PREFIX" = "$HOME/.local" ]; then
  FPATH_ENTRY="\"\$HOME/.local/share/zsh/site-functions\""
else
  FPATH_ENTRY=$(printf '%q' "$PREFIX/share/zsh/site-functions")
fi
if command -v zsh >/dev/null 2>&1 && ! grep -qF "$MARKER" "$HOME/.zshrc" 2>/dev/null; then
  {
    echo ""
    echo "$MARKER"
    echo "fpath+=($FPATH_ENTRY)"
    echo "autoload -U compinit && compinit -u"
  } >> "$HOME/.zshrc"
  echo "added the completion line to ~/.zshrc; open a new shell or source it"
fi

echo "installed rstop to $PREFIX/bin/rstop"