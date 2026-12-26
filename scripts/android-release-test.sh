#!/bin/sh
# The release test (scripts/release-test.mjs) in the Android app installed on the phone: every
# level walked, shown and taught inside the app's own page (the person, 2026-12-12: 「Run full test
# Android version」). Phone over USB or Wi-Fi (scripts/android-wifi.sh); ANDROID_SERIAL picks one.
#   scripts/android-release-test.sh
set -e
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
# The dev version (android/package.sh --dev), installed beside the signed one: the store's cannot be inspected (#2084).
PKG=io.github.wangchengyeh.yoga2.dev
DEVTOOLS=${DEVTOOLS:-9334}   # two phones at once: a port each
. scripts/android-volume.sh; quiet_volume 0   # silent, put back however it ends (docs/RULES.md 9)
"$ADB" shell am force-stop $PKG; "$ADB" shell am force-stop org.chromium.chrome 2>/dev/null   # its tabs' graphics memory (issue 381)
"$ADB" shell am start -n $PKG/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true >/dev/null   # selftest: lets the page be inspected
PID=""; for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 2
  for p in $("$ADB" shell pidof $PKG | tr -d '\r'); do "$ADB" shell cat /proc/net/unix | grep -q "webview_devtools_remote_$p\$" && PID=$p; done
  [ -n "$PID" ] && break
done
[ -n "$PID" ] || { echo "The app's page did not come up for inspection."; exit 1; }
"$ADB" forward tcp:$DEVTOOLS localabstract:webview_devtools_remote_$PID >/dev/null
CODE=0; node scripts/release-test.mjs --attach=$DEVTOOLS || CODE=$?
"$ADB" forward --remove tcp:$DEVTOOLS || true
exit $CODE
