#!/bin/sh
# The sound check (scripts/sound-check.mjs) in the Android app on the phone: the phone's own microphone records each
# level's show as its speaker plays it, and the show's music must be found second by second (the person, 2026-12-14).
# Phone over USB or Wi-Fi (scripts/android-wifi.sh); ANDROID_SERIAL picks one. The dev version (#2084).
# It must be heard, so it runs only by day (docs/RULES.md 9); at night nothing is touched and it ends with 3.
# The media volume is SOUND_VOLUME of its maximum (15 %) for the run and put back after, however it ends (#1781: scripts/android-volume.sh).
#   scripts/android-sound-check.sh [--levels=2,3]
set -e
cd "$(dirname "$0")/.."
node scripts/silent-page.mjs || exit 3
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
PKG=io.github.wangchengyeh.yoga2.dev
"$ADB" shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null || true
. scripts/android-volume.sh; quiet_volume $TEST_PERCENT
mkdir -p test-results/sound/android; echo "$NOW of $MAX" > test-results/sound/android/volume-before.txt
"$ADB" shell input keyevent KEYCODE_WAKEUP
"$ADB" shell am force-stop $PKG
"$ADB" shell am start -n $PKG/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true >/dev/null
PID=""; for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 2
  for p in $("$ADB" shell pidof $PKG | tr -d '\r'); do "$ADB" shell cat /proc/net/unix | grep -q "webview_devtools_remote_$p\$" && PID=$p; done
  [ -n "$PID" ] && break
done
[ -n "$PID" ] || { echo "The app's page did not come up for inspection."; exit 1; }
"$ADB" forward tcp:9336 localabstract:webview_devtools_remote_$PID >/dev/null
# #1636: listening on by default, as the app is used (the phone in call mode, the coach as call audio); --listening=off
# given here still wins (sound-check.mjs takes the first).
CODE=0; node scripts/sound-check.mjs --attach=9336 --out=test-results/sound/android --adb="$ADB" "$@" --listening=on || CODE=$?
"$ADB" forward --remove tcp:9336 || true
# Void (2): no tone heard, or somebody turned the volume by hand; the night came (3): the app is closed before the volume goes back up.
{ [ $CODE -ne 2 ] && [ $CODE -ne 3 ]; } || "$ADB" shell am force-stop $PKG || true
exit $CODE
