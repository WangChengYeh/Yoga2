#!/bin/sh
# mac/icon/icon.svg → mac/icon/Yoga2.icns (Chrome renders the SVG, iconutil packs it).
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP=$(mktemp -d); SET="$TMP/Yoga2.iconset"; mkdir -p "$SET"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 --window-size=1024,1024 --screenshot="$TMP/1024.png" "file://$PWD/icon.svg" >/dev/null 2>&1
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/1024.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  d=$((s*2)); sips -z $d $d "$TMP/1024.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o Yoga2.icns
cp "$TMP/1024.png" icon-1024.png
rm -rf "$TMP"; echo "mac/icon/Yoga2.icns"
