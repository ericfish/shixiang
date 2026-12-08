#!/bin/bash
# macOS, with librsvg installed (brew install librsvg).
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
icons="$tmp/拾像.iconset"
mkdir -p "$icons" build
for size in 16 32 128 256 512; do
  for scale in 1 2; do
    suffix=''
    if [ "$scale" = 2 ]; then suffix='@2x'; fi
    px=$((size * scale))
    rsvg-convert -w "$px" -h "$px" web/shixiang.svg -o "$icons/icon_${size}x${size}${suffix}.png"
  done
done
iconutil -c icns -o build/icon.icns "$icons"
