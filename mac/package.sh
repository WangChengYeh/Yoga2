#!/bin/sh
# Packs the Mac app: the web files inside Yoga2.app, then zips it for a GitHub Release.
# No AI model inside: the app downloads Gemma 4 E2B (2 GB) after install, on first use.
#   mac/package.sh
# Output: mac/build/Yoga2.app and mac/build/Yoga2-<version>-mac.zip
set -e
cd "$(dirname "$0")/.."
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
npm run build >/dev/null
git checkout -q public/models/student-v1.glb 2>/dev/null || true
./mac/build.sh >/dev/null
WEB=mac/build/Yoga2.app/Contents/Resources/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -R dist/. "$WEB/"
codesign --force --sign - --entitlements mac/Yoga2.entitlements mac/build/Yoga2.app
ZIP="mac/build/Yoga2-$VERSION-mac.zip"
rm -f "$ZIP"; ditto -c -k --keepParent mac/build/Yoga2.app "$ZIP"
echo "app $(du -sh mac/build/Yoga2.app | cut -f1)  zip $(du -h "$ZIP" | cut -f1)  $ZIP"
