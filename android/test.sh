#!/bin/sh
# Installs the packed dev version (android/package.sh --dev) on the connected phone or emulator and runs the app's checks.
#   android/test.sh [path/to/Yoga2-X.Y.Z-android-dev.apk]
# Two passes on a phone with Gemini Nano: the app's own choice, then Gemma 4 (noSystemAI).
set -e
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
# This checkout's version, never just the newest file there (#2429): the last one built could be of an older version.
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
APK=${1:-android/build/out/Yoga2-$VERSION-android-dev.apk}
[ -f "$APK" ] || { echo "No $APK: android/package.sh --dev, then this again" >&2; exit 1; }
# Always the dev version, installed beside the signed one: the store's version takes nothing from a test that starts it, so its
# page cannot be inspected (#2084). The same code; TestStart (android/app/src/debug and release) is what differs, and the key.
case "$APK" in *-android-dev.apk) ;; *) echo "The tests need the dev version: android/package.sh --dev, then this again (not ${APK:-an APK: none is here})" >&2; exit 1 ;; esac
PKG=io.github.wangchengyeh.yoga2.dev
"$ADB" wait-for-device
echo "Installing $APK"; SAID=$("$ADB" install -r "$APK" 2>&1) || { echo "FAIL: not installed, nothing tested: $SAID"; exit 1; }; echo "$SAID" | tail -1
# Some phones (ColorOS) refuse pm grant over USB; that is fine when the person already allowed them.
for P in CAMERA RECORD_AUDIO; do
  "$ADB" shell pm grant $PKG android.permission.$P 2>/dev/null ||
    "$ADB" shell dumpsys package $PKG | grep -q "android.permission.$P: granted=true" ||
    { echo "Allow the camera and microphone for Yoga2 on the phone, then run this again."; exit 1; }
done
mkdir -p test-results/android
# At night silent (docs/RULES.md 9): the checks that need the speaker are skipped, and the report says so. By day they
# run: SOUND_VOLUME (15 %) for the run, and only while the
# self-test measures a sentence from the speaker is it MEASURE_VOLUME (default 40 %), then quiet again. Put back after,
# however it ends (#1781: scripts/android-volume.sh).
. scripts/android-volume.sh; quiet_volume $TEST_PERCENT
echo "$NOW of $MAX" > test-results/android/volume-before.txt
export YOGA2_ADB="$ADB" YOGA2_QUIET_VOLUME=$(( MAX * TEST_PERCENT / 100 )) YOGA2_MEASURE_VOLUME=$(( MAX * ${MEASURE_VOLUME:-40} / 100 ))
if [ "$TEST_PERCENT" != 0 ]; then echo "${MEASURE_VOLUME:-40} % only while measuring the speaker"; else echo "Night: silent, the speaker checks are skipped"; fi
run() { # $1: report name, $2: --ez noSystemAI true|false
  # Asked again at each pass: the night may have come since the first.
  node scripts/silent-page.mjs 2>/dev/null || "$ADB" shell "$(yoga2_set_volume 0)" >/dev/null 2>&1 || true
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
  [ $C -ne 3 ] || "$ADB" shell am force-stop $PKG || true   # the night came: closed before the volume goes back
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
