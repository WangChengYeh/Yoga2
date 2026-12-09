#!/bin/sh
# Packs the offline Mac app: web files + AI library + one AI model inside
# Yoga2.app, then zips it for a GitHub Release.
#   mac/package.sh [--model 1.5B]
# Output: mac/build/Yoga2.app and mac/build/Yoga2-<version>-mac-<model>.zip
set -e
cd "$(dirname "$0")/.."
MODEL=1.5B
while [ $# -gt 0 ]; do case "$1" in --model) MODEL=$2; shift ;; esac; shift; done
ID="Qwen2.5-$MODEL-Instruct-q4f16_1-MLC"
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
node scripts/prepare-app-ai.mjs --model "$MODEL"
npm run build >/dev/null
git checkout -q public/models/student-v1.glb 2>/dev/null || true
./mac/build.sh >/dev/null
WEB=mac/build/Yoga2.app/Contents/Resources/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -R dist/. "$WEB/"
mkdir -p "$WEB/ai"
cp -R ".cache/app-ai/$ID/web-llm" ".cache/app-ai/$ID/lib" ".cache/app-ai/$ID/models" "$WEB/ai/"
cp ".cache/app-ai/$ID/manifest.json" "$WEB/ai/manifest.json"
codesign --force --sign - --entitlements mac/Yoga2.entitlements mac/build/Yoga2.app
ZIP="mac/build/Yoga2-$VERSION-mac-$MODEL.zip"
rm -f "$ZIP"; ditto -c -k --keepParent mac/build/Yoga2.app "$ZIP"
echo "app $(du -sh mac/build/Yoga2.app | cut -f1)  zip $(du -h "$ZIP" | cut -f1)  $ZIP"
