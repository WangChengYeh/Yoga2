#!/bin/sh
# Installs the packed APK on the connected phone or emulator and runs the app's checks.
#   android/test.sh [path/to/app.apk]
# Two passes on a phone with Gemini Nano: the app's own choice, then Gemma 4 (noSystemAI).
set -e
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
APK=${1:-$(ls -t android/build/out/*.apk | head -1)}
PKG=io.github.wangchengyeh.yoga2
"$ADB" wait-for-device
echo "Installing $APK"; "$ADB" install -r "$APK" | tail -1
# Some phones (ColorOS) refuse pm grant over USB; that is fine when the person already allowed them.
for P in CAMERA RECORD_AUDIO; do
  "$ADB" shell pm grant $PKG android.permission.$P 2>/dev/null ||
    "$ADB" shell dumpsys package $PKG | grep -q "android.permission.$P: granted=true" ||
    { echo "Allow the camera and microphone for Yoga2 on the phone, then run this again."; exit 1; }
done
mkdir -p test-results/android
run() { # $1: report name, $2: --ez noSystemAI true|false
  "$ADB" shell am force-stop $PKG
  "$ADB" shell am start -n $PKG/.MainActivity --ez selftest true --ez noSystemAI $2 >/dev/null
  sleep 3
  PID=$("$ADB" shell pidof $PKG | tr -d '\r')
  "$ADB" forward tcp:9333 localabstract:webview_devtools_remote_$PID >/dev/null
  node scripts/android-self-test.mjs 9333 "$PWD/test-results/android/$1.json"; C=$?
  "$ADB" forward --remove tcp:9333 || true
  return $C
}
# A phone with Gemini Nano runs it first; then a second pass with Gemma 4 (noSystemAI).
CODE=0
echo "== AI: the app's own choice (Gemini Nano when the phone has it)"
run self-test false || CODE=1
if grep -q "AI 對話已開啟 · 本機 Gemini Nano" test-results/android/self-test.json; then
  echo "== AI: Gemma 4 (noSystemAI)"
  run self-test-gemma true || CODE=1
fi
exit $CODE
