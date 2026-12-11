#!/bin/sh
# Render scripts/og/share.html to assets/og.png (1200 × 630), the picture shown when a Signal link is shared.
cd "$(dirname "$0")/../.." || exit 1
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 \
  --screenshot="$PWD/assets/og.png" "file://$PWD/scripts/og/share.html"
