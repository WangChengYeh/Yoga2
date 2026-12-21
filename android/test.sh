#!/bin/sh
# Installs the packed APK on the connected phone or emulator and runs the app's checks.
#   android/test.sh [path/to/app.apk]
# Two passes on a phone with Gemini Nano: the app's own choice, then Gemma 4 (noSystemAI).
set -e
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
APK=${1:-$(ls -t android/build/out/*.apk | head -1)}
# YOGA2_DEV=1: the dev version (android/package.sh --dev), installed beside the signed one.
PKG=io.github.wangchengyeh.yoga2${YOGA2_DEV:+.dev}
"$ADB" wait-for-device
echo "Installing $APK"; SAID=$("$ADB" install -r "$APK" 2>&1) || { echo "FAIL: not installed, nothing tested: $SAID"; exit 1; }; echo "$SAID" | tail -1
# Some phones (ColorOS) refuse pm grant over USB; that is fine when the person already allowed them.
for P in CAMERA RECORD_AUDIO; do
  "$ADB" shell pm grant $PKG android.permission.$P 2>/dev/null ||
    "$ADB" shell dumpsys package $PKG | grep -q "android.permission.$P: granted=true" ||
    { echo "Allow the camera and microphone for Yoga2 on the phone, then run this again."; exit 1; }
done
mkdir -p test-results/android
# #1636: the coach's sentence is measured from the speaker, so the media volume is set to SOUND_VOLUME of its maximum
# (default 60 %) for the run and put back after (as android-sound-check.sh). Its level is in the report either way.
VOL=$("$ADB" shell cmd media_session volume --stream 3 --get 2>/dev/null | tr -d '\r' | sed -n 's/.*volume is \([0-9]*\) in range \[\([0-9]*\)\.\.\([0-9]*\)\].*/\1 \3/p')
NOW=${VOL% *}; MAX=${VOL#* }; [ -n "$MAX" ] || MAX=15
echo "Media volume $NOW of $MAX; ${SOUND_VOLUME:-60} % for the run"
"$ADB" shell cmd media_session volume --stream 3 --set $(( MAX * ${SOUND_VOLUME:-60} / 100 )) >/dev/null 2>&1 || true
trap '[ -n "$NOW" ] && "$ADB" shell cmd media_session volume --stream 3 --set $NOW >/dev/null 2>&1' EXIT
run() { # $1: report name, $2: --ez noSystemAI true|false
  "$ADB" shell am force-stop $PKG
  "$ADB" shell am start -n $PKG/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true --ez noSystemAI $2 >/dev/null
  sleep 3
  # pidof can list two processes (a phone keeps an old one a moment): take the one with a page to inspect.
  PID=""; for i in 1 2 3 4 5; do
    for p in $("$ADB" shell pidof $PKG | tr -d '\r'); do "$ADB" shell cat /proc/net/unix | grep -q "webview_devtools_remote_$p\$" && PID=$p; done
    [ -n "$PID" ] && break; sleep 2
  done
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
