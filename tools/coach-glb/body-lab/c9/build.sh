#!/bin/bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export PYTHONPATH="$here/../..:$here/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
test "$#" = 2 && test ! -e "$2" || { echo 'Usage: build.sh C5S.glb NEW.glb' >&2; exit 2; }
python3 "$here/standing.py" "$1" "$tmp/C7.glb"
python3 "$here/correct.py" "$tmp/C7.glb" "$tmp/C9.glb"
cp "$tmp/C9.glb" "$2"
