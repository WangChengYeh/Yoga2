#!/bin/sh
# Packs the iPhone app: the web files inside Yoga2.app (web/). No AI model inside: the app
# downloads Gemma 4 E2B after install, on first use, where WebGPU allows it.
#   ios/package.sh [--device [--team TEAMID]]
# Simulator build by default; --device builds for a real iPhone, signed with the Xcode team
# (TEAMID, e.g. a free Personal Team), and installs it on the iPhone plugged in by USB.
# Output: ios/build/Build/Products/<config>-iphone*/Yoga2.app
set -e
cd "$(dirname "$0")/.."
SDK=iphonesimulator; TEAM=
while [ $# -gt 0 ]; do case "$1" in --device) SDK=iphoneos ;; --team) shift; TEAM=$1 ;; esac; shift; done
npm run build >/dev/null
git checkout -q public/models/student-v1.glb 2>/dev/null || true
if [ $SDK = iphonesimulator ]; then DEST='generic/platform=iOS Simulator'; SIGN=CODE_SIGNING_ALLOWED=NO; else DEST='generic/platform=iOS'; SIGN="-allowProvisioningUpdates ${TEAM:+DEVELOPMENT_TEAM=$TEAM}"; fi
xcodebuild -quiet -project ios/Yoga2.xcodeproj -scheme Yoga2 -configuration Release -destination "$DEST" -derivedDataPath ios/build build $SIGN MARKETING_VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1) CURRENT_PROJECT_VERSION=$(date +%Y%m%d%H%M)
APP=ios/build/Build/Products/Release-$SDK/Yoga2.app
WEB=$APP/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -R dist/. "$WEB/"
if [ $SDK = iphonesimulator ]; then codesign --force --sign - "$APP" 2>/dev/null || true
else
  # web/ was added after signing: sign again with the same identity and profile.
  ID=$(codesign -dvv "$APP" 2>&1 | sed -n 's/^Authority=//p' | head -1)
  codesign -d --entitlements :- "$APP" > ios/build/entitlements.plist 2>/dev/null
  codesign --force --sign "$ID" --entitlements ios/build/entitlements.plist "$APP"
  PHONE=$(xcrun devicectl list devices 2>/dev/null | grep -E 'physical' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
  [ -n "$PHONE" ] && xcrun devicectl device install app --device "$PHONE" "$APP" && echo "installed on $PHONE"
fi
echo "app $(du -sh "$APP" | cut -f1)  $APP"
