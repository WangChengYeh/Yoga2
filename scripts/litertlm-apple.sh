#!/bin/sh
# LiteRT-LM for the Mac and iPhone apps (native AI): Google's prebuilt library and its Swift API,
# downloaded once into .cache/litertlm/<version>/ (checksums from LiteRT-LM's Package.swift).
#   scripts/litertlm-apple.sh            prints the folder
# Inside: CLiteRTLM.xcframework (iPhone), CLiteRTLM_mac.xcframework (Mac), swift/*.swift (the API);
# the iPhone files are also copied into the local package ios/LiteRTLM/.
set -e
cd "$(dirname "$0")/.."
V=0.20.1
IOS_SHA=f7f688d9e76d3648a947f1fa750b4435798fedb6aa15d02df617ead4ef5c9d28
MAC_SHA=218b155de9ec297c208033d53644250f535daba7f2338e7830eac4f7c8315095
DIR=.cache/litertlm/$V
mkdir -p "$DIR"
fetch() { # name sha
  [ -d "$DIR/$1.xcframework" ] && return
  curl -sfL -o "$DIR/$1.zip" "https://github.com/google-ai-edge/LiteRT-LM/releases/download/v$V/$1.xcframework.zip"
  echo "$2  $DIR/$1.zip" | shasum -a 256 -c - >/dev/null || { echo "checksum mismatch: $1" >&2; rm -f "$DIR/$1.zip"; exit 1; }
  (cd "$DIR" && unzip -qo "$1.zip" && rm "$1.zip")
}
fetch CLiteRTLM "$IOS_SHA"
fetch CLiteRTLM_mac "$MAC_SHA"
if [ ! -f "$DIR/swift/Engine.swift" ]; then
  mkdir -p "$DIR/swift"
  for f in Benchmark Config Conversation EmbeddingEngine EmbeddingEngineConfig Engine ExperimentalFlags LiteRTLMError Message ModelInfo ResponseFormat Tool ToolChoice ToolManager; do
    curl -sfL -o "$DIR/swift/$f.swift" "https://raw.githubusercontent.com/google-ai-edge/LiteRT-LM/v$V/swift/$f.swift"
  done
fi
# The iPhone app's local package (ios/LiteRTLM): the same files, copied in.
PKG=ios/LiteRTLM
[ -d "$PKG/CLiteRTLM.xcframework" ] || cp -R "$DIR/CLiteRTLM.xcframework" "$PKG/"
mkdir -p "$PKG/Sources/LiteRTLM"; cp "$DIR"/swift/*.swift "$PKG/Sources/LiteRTLM/"
echo "$DIR"
