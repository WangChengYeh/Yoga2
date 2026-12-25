#!/bin/sh
# Packs the iPhone app: the web files inside Yoga2.app (web/). The AI runs natively (LiteRT-LM,
# NativeLLM.swift); no model inside: the app downloads Gemma 4 E2B (2.6 GB) on first use, with the person's OK.
#   ios/package.sh [--device [--team TEAMID] [--no-install]] | --store [--own] --team TEAMID
# --store: the file for App Store Connect (ios/build/store/Yoga2.ipa; docs/STORE_IOS.md). Needs a team in the paid Apple
# Developer Program, signed in to Xcode; a free Personal Team cannot make it. Nothing is uploaded here.
# --own: the owner's own TestFlight build, with the line to their host (docs/REMOTE.md). Without it that line is neither in the app nor in its page:
# this is the one to send in for review (issue 2387; scripts/store-page.mjs, CloudLink.swift NO_LINE).
# Simulator build by default; --device builds for a real iPhone, signed with the Xcode team
# (TEAMID, e.g. a free Personal Team), and installs it on the iPhone plugged in by USB.
# Output: ios/build/Build/Products/<config>-iphone*/Yoga2.app; with --device also
# ios/build/Yoga2-X.Y.Z-iphone.ipa (installs only on the team's registered iPhones).
set -e
cd "$(dirname "$0")/.."
SDK=iphonesimulator; STORE=; OWN=; TEAM=; INSTALL=1
while [ $# -gt 0 ]; do case "$1" in --device) SDK=iphoneos ;; --team) shift; TEAM=$1 ;; --no-install) INSTALL= ;; --store) STORE=1; SDK=iphoneos ;; --own) OWN=1 ;; esac; shift; done
npm run build >/dev/null
scripts/litertlm-apple.sh >/dev/null # native AI: LiteRT-LM into the local package ios/LiteRTLM
if [ $SDK = iphonesimulator ]; then DEST='generic/platform=iOS Simulator'; SIGN=CODE_SIGNING_ALLOWED=NO; else DEST='generic/platform=iOS'; SIGN="-allowProvisioningUpdates ${TEAM:+DEVELOPMENT_TEAM=$TEAM}"; fi
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1); NUMBERS="MARKETING_VERSION=$VERSION CURRENT_PROJECT_VERSION=$(date +%Y%m%d%H%M)"
if [ -n "$STORE" ]; then
  [ -n "$TEAM" ] || { echo "--store needs --team TEAMID (developer.apple.com → Membership)" >&2; exit 1; }
  ARCHIVE=ios/build/Yoga2.xcarchive; rm -rf "$ARCHIVE" ios/build/store
  xcodebuild -quiet -project ios/Yoga2.xcodeproj -scheme Yoga2 -configuration Release -destination "$DEST" -derivedDataPath ios/build -archivePath "$ARCHIVE" archive $SIGN $NUMBERS "SWIFT_ACTIVE_COMPILATION_CONDITIONS=\$(inherited) STORE$([ -n "$OWN" ] || echo ' NO_LINE')"
  # The web files go into the archive; the export signs everything again with the store's certificate.
  WEB=$ARCHIVE/Products/Applications/Yoga2.app/web; mkdir -p "$WEB"; cp -RL dist/. "$WEB/"; cp android/app/src/main/assets/tts-shim.js "$WEB/tts-shim.js"
  rm -rf "$WEB/vendor/litert-lm/wasm"   # the web's AI (123 MB): the app's AI is native (LiteRT-LM), the page never loads this here (devices/ai/runner.js)
  [ -n "$OWN" ] || node scripts/store-page.mjs "$WEB/index.html"
  echo "$([ -n "$OWN" ] && echo 'for the owner: do not send this one in for review' || echo 'for review: without the line to the host')"
  echo "archive $(du -sh "$ARCHIVE/Products/Applications/Yoga2.app" | cut -f1)  $ARCHIVE"
  sed "s/TEAMID/$TEAM/" ios/ExportOptions.plist > ios/build/ExportOptions.plist
  xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist ios/build/ExportOptions.plist -exportPath ios/build/store -allowProvisioningUpdates
  ls -la ios/build/store/*.ipa; exit 0
fi
xcodebuild -quiet -project ios/Yoga2.xcodeproj -scheme Yoga2 -configuration Release -destination "$DEST" -derivedDataPath ios/build build $SIGN $NUMBERS
APP=ios/build/Build/Products/Release-$SDK/Yoga2.app
WEB=$APP/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -RL dist/. "$WEB/"   # -L: a linked file (a model kept in a cache) goes in as the file; iOS refuses an app with a link out of it
rm -rf "$WEB/vendor/litert-lm/wasm"   # the web's AI (123 MB): the app's AI is native (LiteRT-LM), the page never loads this here
# The coach's voice through the app (the same shim as Android): see SpeechBridge.swift.
cp android/app/src/main/assets/tts-shim.js "$WEB/tts-shim.js"
if [ $SDK = iphonesimulator ]; then codesign --force --sign - "$APP" 2>/dev/null || true
else
  # web/ was added after signing: sign again with the same identity and profile.
  ID=$(codesign -dvv "$APP" 2>&1 | sed -n 's/^Authority=//p' | head -1)
  codesign -d --entitlements :- "$APP" > ios/build/entitlements.plist 2>/dev/null
  codesign --force --sign "$ID" --entitlements ios/build/entitlements.plist "$APP"
  VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
  rm -rf ios/build/ipa; mkdir -p ios/build/ipa/Payload; cp -R "$APP" ios/build/ipa/Payload/
  (cd ios/build/ipa && rm -f ../Yoga2-$VERSION-iphone.ipa && zip -qry ../Yoga2-$VERSION-iphone.ipa Payload); echo "ipa ios/build/Yoga2-$VERSION-iphone.ipa"
  [ -n "$INSTALL" ] || { echo "app $(du -sh "$APP" | cut -f1)  $APP"; exit 0; }
  PHONE=$(xcrun devicectl list devices 2>/dev/null | grep -E 'physical' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
  [ -n "$PHONE" ] && xcrun devicectl device install app --device "$PHONE" "$APP" && echo "installed on $PHONE"
fi
echo "app $(du -sh "$APP" | cut -f1)  $APP"
