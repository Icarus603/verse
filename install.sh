#!/bin/sh
# curl -fsSL https://raw.githubusercontent.com/Icarus603/verse/main/install.sh | sh
set -eu

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) echo "verse 目前有 macOS 和 Linux 版" >&2; exit 1 ;;
esac
case "$(uname -m)" in
  arm64 | aarch64) arch=arm64 ;;
  x86_64 | amd64) arch=x64 ;;
  *) echo "沒有 $(uname -m) 的版本" >&2; exit 1 ;;
esac

url="${VERSE_URL:-https://github.com/Icarus603/verse/releases/latest/download}/verse-$os-$arch.tar.gz"
dir="$HOME/.local/bin"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "下載 verse（$os-$arch）"
curl -fL --progress-bar "$url" -o "$tmp/verse.tar.gz"
tar -xzf "$tmp/verse.tar.gz" -C "$tmp"
mkdir -p "$dir"
install -m 755 "$tmp/verse" "$dir/verse"

case ":$PATH:" in
  *":$dir:"*) echo "裝好了，打 verse 就能開始" ;;
  *)
    case "${SHELL:-}" in
      */zsh) rc="$HOME/.zshrc" ;;
      */bash) [ "$os" = darwin ] && rc="$HOME/.bash_profile" || rc="$HOME/.bashrc" ;;
      *) rc="$HOME/.profile" ;;
    esac
    line='export PATH="$HOME/.local/bin:$PATH"'
    grep -qsF "$line" "$rc" || printf '\n%s\n' "$line" >> "$rc"
    echo "裝好了，開一個新的終端機視窗，打 verse 就能開始"
    ;;
esac
