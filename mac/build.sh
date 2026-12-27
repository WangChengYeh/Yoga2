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
# Native AI: LiteRT-LM (scripts/litertlm-apple.sh). Its Swift API is built as a module; Google's
# library goes in Contents/Frameworks (this Mac's architecture only).
LRT=$(../scripts/litertlm-apple.sh); LRT="$(cd "../$LRT" && pwd)"; LIB=$LRT/CLiteRTLM_mac.xcframework/macos-arm64_x86_64
TARGET="$(uname -m)-apple-macos14.0"; MOD=build/litertlm-$(uname -m)
mkdir -p "$MOD" "$APP/Contents/Frameworks"
if [ ! -f "$MOD/libLiteRTLM.a" ]; then
  swiftc -O -target "$TARGET" -parse-as-library -module-name LiteRTLM -static -emit-library -emit-module -emit-module-path "$MOD/LiteRTLM.swiftmodule" \
    -o "$MOD/libLiteRTLM.a" -I "$LIB/Headers" "$LRT"/swift/*.swift 2>&1 | grep -E "error" || true
fi
rm -f "$APP/Contents/Frameworks/libCLiteRTLM_mac.dylib"
lipo "$LIB/libCLiteRTLM_mac.dylib" -thin "$(uname -m)" -output "$APP/Contents/Frameworks/libCLiteRTLM_mac.dylib"
codesign --force --sign - "$APP/Contents/Frameworks/libCLiteRTLM_mac.dylib"
# 「讓 AI 操作」 (docs/REMOTE.md) is the iPhone app's own code, without its line to a host (NO_LINE). REMOTE_CHECK=1 (mac/test.sh) puts its self-test in: that one
# presses the switch by itself, so it is in no app that is released.
swiftc -O -target "$TARGET" -o "$APP/Contents/MacOS/Yoga2" -I "$MOD" -I "$LIB/Headers" -L "$MOD" -lLiteRTLM -L "$LIB" -lCLiteRTLM_mac \
  -Xlinker -rpath -Xlinker @executable_path/../Frameworks -Xlinker -weak_framework -Xlinker FoundationModels \
  Yoga2/main.swift Yoga2/SpeechBridge.swift Yoga2/SelfTest.swift Yoga2/LocalServer.swift Yoga2/HeatBridge.swift Yoga2/NativeLLM.swift Yoga2/SystemLLM.swift Yoga2/AppGuard.swift \
  Yoga2/RemotePlace.swift Yoga2/RemoteKeys.swift ../ios/Yoga2/RemoteServer.swift ../ios/Yoga2/RemoteGuard.swift ../ios/Yoga2/PhoneCertificate.swift \
  ../ios/Yoga2/CloudLink.swift ../ios/Yoga2/RemoteCheck.swift -D NO_LINE ${REMOTE_CHECK:+-D REMOTE_CHECK}
cp ../android/app/src/main/assets/llm-shim.js ../android/app/src/main/assets/speech-shim.js ../src/devices/ai/llm-models.json "$APP/Contents/Resources/"
sed "s/VERSION/$VERSION/" Info.plist > "$APP/Contents/Info.plist"
cp -R en.lproj zh-Hant.lproj zh-Hans.lproj "$APP/Contents/Resources/"   # what macOS asks with, in English too; the menu bar follows (inEnglish)
cp icon/Yoga2.icns "$APP/Contents/Resources/Yoga2.icns"
codesign --force --sign - --entitlements Yoga2.entitlements "$APP"
[ -d "$APP/Contents/Resources/web" ] && echo "$APP ($VERSION, offline: web files and AI inside)" || echo "$APP ($VERSION, opens the site: run mac/package.sh for the offline app)"
