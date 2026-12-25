#!/usr/bin/env bash
# Run at repository root after npm run build. Use a fresh folder each time.
set -euo pipefail
test $# -eq 3 || { echo 'Usage: bash render-boards.sh before.glb after.glb fresh-folder' >&2; exit 2; }
dir=$(cd "$(dirname "$0")" && pwd)
export PYTHONDONTWRITEBYTECODE=1
for file in "$1" "$2" dist/coach/lesson/rig.js dist/devices/display/scene.js; do
    test -s "$file" || { echo "Missing $file" >&2; exit 1; }
done
node -e 'require("sharp")'
python3 - <<'PY'
import numpy, scipy
from PIL import ImageFont
for name in ('Regular', 'Bold'):
    ImageFont.truetype(f'NotoSansCJK-{name}.ttc', 30, index=3)
PY
mkdir -p "$3"
job=$(cd "$3" && pwd)
mkdir "$job/before" "$job/after" "$job/result"
if ! test "$1" -ef "$job/before.glb"; then cp "$1" "$job/before.glb"; fi
cp "$2" "$job/after.glb"
if cmp -s "$job/before.glb" "$job/after.glb"; then
    echo 'Expected two different leg models.' >&2
    exit 1
fi
for version in before after; do
    for mode in standing holds; do
        node "$dir/legs.mjs" "$job/$version.glb" "$job/$version" "$mode"
    done
done
node "$dir/boards.cjs" "$dir" "$job/before" "$job/after" "$job/result"
python3 "$dir/leg_profile.py" "$dir" "$job/before" "$job/after" "$job/result"
python3 "$dir/check_boards.py" "$job"
