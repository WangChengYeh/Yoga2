#!/bin/bash
set -eu
cd "$(dirname "$0")"
python3 measure.py
python3 zoom.py
python3 test_c9.py
node -e 'const fs=require("fs");fs.writeFileSync("left.html",fs.readFileSync("tmpl","utf8").replace("=DATA","="+fs.readFileSync("values.json","utf8")))'
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for name in zoom left; do
 size=1184,900
 if [ "$name" = left ]; then size=1240,1130; fi
 "${CHROMIUM_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless --disable-gpu --user-data-dir="$tmp" --hide-scrollbars --window-size="$size" --screenshot="$PWD/$name.png" "file://$PWD/$name.html"
done
