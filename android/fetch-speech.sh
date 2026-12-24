#!/bin/sh
# Speech recognition inside the app (sherpa-onnx, Apache-2.0) for phones with no recognition
# service (Chinese ROMs without Google). Fetched once into .cache, checked, never in git.
# Used by android/package.sh.
#   sh android/fetch-speech.sh            the library (android/app/libs) and the model (assets/asr)
#   sh android/fetch-speech.sh --library  the library only (enough to compile)
set -e
cd "$(dirname "$0")/.."
fetch() { # $1 url, $2 file, $3 sha256
  [ -f "$2" ] && [ "$(shasum -a 256 "$2" | cut -d' ' -f1)" = "$3" ] && return 0
  curl -sfL -o "$2.part" "$1" && [ "$(shasum -a 256 "$2.part" | cut -d' ' -f1)" = "$3" ] && mv "$2.part" "$2" || { echo "download failed or changed: $1" >&2; rm -f "$2.part"; exit 1; }
}
mkdir -p .cache android/app/libs
SHERPA=https://github.com/k2-fsa/sherpa-onnx/releases/download
fetch $SHERPA/v2.0.4/sherpa-onnx-static-link-onnxruntime-2.0.4.aar .cache/sherpa-onnx-2.0.4.aar 0a8a733aeec4da28f0a22375606ee1c7d8b9c7125babd707a9a0d4e3a3975087
cp .cache/sherpa-onnx-2.0.4.aar android/app/libs/sherpa-onnx.aar
[ "$1" = --library ] && exit 0
fetch $SHERPA/asr-models/sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01.tar.bz2 .cache/asr-zh-small-ctc-int8.tar.bz2 b3b309f7ce4a737195fcc6963ea19b0653a7d3401580af5ae0d3e284cbb71f0b
ASR=android/app/src/main/assets/asr; rm -rf "$ASR"; mkdir -p "$ASR"
tar xjf .cache/asr-zh-small-ctc-int8.tar.bz2 -C "$ASR" '*/model.int8.onnx' '*/tokens.txt'
mv "$ASR"/*/model.int8.onnx "$ASR"/*/tokens.txt "$ASR"/; rmdir "$ASR"/*/
node android/speech-commands.mjs "$ASR/tokens.txt" "$ASR/commands.fst"   # the short commands, heard better (issue 2110)
