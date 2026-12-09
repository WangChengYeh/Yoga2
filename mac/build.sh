#!/bin/sh
# Builds mac/build/Yoga2.app with the Command Line Tools (no Xcode project needed).
set -e
# Xcode selected but its license not accepted yet: use the Command Line Tools.
if ! xcrun --find swiftc >/dev/null 2>&1 && [ -d /Library/Developer/CommandLineTools ]; then export DEVELOPER_DIR=/Library/Developer/CommandLineTools; fi
cd "$(dirname "$0")"
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' ../package.json | head -1)
APP=build/Yoga2.app
# Keep the packed web files and AI (Resources/web) if the app was packed: a
# rebuild of the app code must not turn the offline app into one that needs the site.
rm -rf "$APP/Contents/MacOS" "$APP/Contents/_CodeSignature" "$APP/Contents/Info.plist"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O -target "$(uname -m)-apple-macos14.0" -o "$APP/Contents/MacOS/Yoga2" Yoga2/main.swift Yoga2/SpeechBridge.swift Yoga2/SelfTest.swift Yoga2/LocalServer.swift
sed "s/VERSION/$VERSION/" Info.plist > "$APP/Contents/Info.plist"
cp icon/Yoga2.icns "$APP/Contents/Resources/Yoga2.icns"
codesign --force --sign - --entitlements Yoga2.entitlements "$APP"
[ -d "$APP/Contents/Resources/web" ] && echo "$APP ($VERSION, offline: web files and AI inside)" || echo "$APP ($VERSION, opens the site: run mac/package.sh for the offline app)"
