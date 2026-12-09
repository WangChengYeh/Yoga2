#!/bin/sh
# Packs the offline iPhone app: web files + AI library + one AI model inside Yoga2.app (web/).
#   ios/package.sh [--model 0.5B] [--half f16|f32] [--device]
# Simulator build by default; --device builds for a real iPhone (needs a signing team in Xcode).
# Output: ios/build/Build/Products/<config>-iphone*/Yoga2.app
set -e
cd "$(dirname "$0")/.."
MODEL=0.5B; HALF=f16; SDK=iphonesimulator
while [ $# -gt 0 ]; do case "$1" in --model) MODEL=$2; shift ;; --half) HALF=$2; shift ;; --device) SDK=iphoneos ;; esac; shift; done
ID="Qwen2.5-$MODEL-Instruct-q4${HALF}_1-MLC"
node scripts/prepare-app-ai.mjs --model "$MODEL" --half "$HALF" >/dev/null
npm run build >/dev/null
git checkout -q public/models/student-v1.glb 2>/dev/null || true
if [ $SDK = iphonesimulator ]; then DEST='generic/platform=iOS Simulator'; SIGN=CODE_SIGNING_ALLOWED=NO; else DEST='generic/platform=iOS'; SIGN=; fi
xcodebuild -quiet -project ios/Yoga2.xcodeproj -scheme Yoga2 -configuration Release -destination "$DEST" -derivedDataPath ios/build build $SIGN
APP=ios/build/Build/Products/Release-$SDK/Yoga2.app
WEB=$APP/web
rm -rf "$WEB"; mkdir -p "$WEB/ai"
cp -R dist/. "$WEB/"
cp -R ".cache/app-ai/$ID/web-llm" ".cache/app-ai/$ID/lib" ".cache/app-ai/$ID/models" "$WEB/ai/"
cp ".cache/app-ai/$ID/manifest.json" "$WEB/ai/manifest.json"
[ $SDK = iphonesimulator ] && codesign --force --sign - "$APP" 2>/dev/null || true
echo "app $(du -sh "$APP" | cut -f1)  $APP"
