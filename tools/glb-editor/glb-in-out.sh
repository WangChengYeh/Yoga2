#!/bin/sh
set -eu
directory=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -z "${GLB_PYTHON:-}" ] && [ -x "$directory/.venv/bin/python" ]; then
  export GLB_PYTHON="$directory/.venv/bin/python"
fi
exec node "$directory/glb-pipeline.mjs" "$@"
