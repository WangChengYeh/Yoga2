#!/bin/sh
# Packs the Mac app: the web files inside Yoga2.app, then zips it for a GitHub Release.
# The AI runs natively (LiteRT-LM, NativeLLM.swift); no model inside: the app downloads
# Gemma 4 E2B (2.6 GB) on first use, with the person's OK.
#   mac/package.sh
# Output: mac/build/Yoga2.app and mac/build/Yoga2-<version>-mac.zip
set -e
cd "$(dirname "$0")/.."
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
npm run build >/dev/null
./mac/build.sh >/dev/null
WEB=mac/build/Yoga2.app/Contents/Resources/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -R dist/. "$WEB/"
rm -rf "$WEB/vendor/litert-lm/wasm"   # the web's AI (123 MB): the app's AI is native (LiteRT-LM), the page never loads this here
codesign --force --sign - --entitlements mac/Yoga2.entitlements mac/build/Yoga2.app
ZIP="mac/build/Yoga2-$VERSION-mac.zip"
rm -f "$ZIP"; ditto -c -k --keepParent mac/build/Yoga2.app "$ZIP"
echo "app $(du -sh mac/build/Yoga2.app | cut -f1)  zip $(du -h "$ZIP" | cut -f1)  $ZIP"
