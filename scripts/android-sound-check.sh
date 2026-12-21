#!/bin/sh
# The sound check (scripts/sound-check.mjs) in the Android app on the phone: the phone's own microphone records each
# level's show as its speaker plays it, and the show's music must be found second by second (the person, 2026-12-14).
# Phone over USB or Wi-Fi (scripts/android-wifi.sh); ANDROID_SERIAL picks one; YOGA2_DEV=1 the dev version.
# The media volume is set to SOUND_VOLUME of its maximum (default 60 %) for the run and put back after.
#   scripts/android-sound-check.sh [--levels=2,3]
set -e
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
PKG=io.github.wangchengyeh.yoga2${YOGA2_DEV:+.dev}
"$ADB" shell pm grant $PKG android.permission.RECORD_AUDIO 2>/dev/null || true
VOL=$("$ADB" shell cmd media_session volume --stream 3 --get 2>/dev/null | tr -d '\r' | sed -n 's/.*volume is \([0-9]*\) in range \[\([0-9]*\)\.\.\([0-9]*\)\].*/\1 \3/p')
NOW=${VOL% *}; MAX=${VOL#* }; [ -n "$MAX" ] || MAX=15
"$ADB" shell cmd media_session volume --stream 3 --set $(( MAX * ${SOUND_VOLUME:-60} / 100 )) >/dev/null 2>&1 || true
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
CODE=0; node scripts/sound-check.mjs --attach=9336 --out=test-results/sound/android "$@" --listening=on || CODE=$?
"$ADB" forward --remove tcp:9336 || true
[ -n "$NOW" ] && "$ADB" shell cmd media_session volume --stream 3 --set $NOW >/dev/null 2>&1 || true
exit $CODE
