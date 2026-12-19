#!/bin/sh
# android-wifi.sh — connect adb to the test Android phone over Wi-Fi, no USB cable needed.
# (The person, 2026-12-12: 「create a wifi connect, not always rely on usb」.)
#
# Once per phone (Android 11+): Settings → Developer options → Wireless debugging → on →
# 「Pair device with pairing code」, then
#   scripts/android-wifi.sh pair <ip:pairing-port> <code>
# After that, with the phone on the same Wi-Fi and Wireless debugging on:
#   scripts/android-wifi.sh            # finds the phone by mDNS and connects
# The connect port changes each time Wireless debugging is turned on; mDNS finds the new one.
set -eu
ADB="${ADB:-$(command -v adb || echo "$HOME/Library/Android/sdk/platform-tools/adb")}"
if [ "${1:-}" = pair ]; then "$ADB" pair "$2" "$3"; shift 3; fi
found=$("$ADB" mdns services | awk '/_adb-tls-connect\._tcp/ {print $NF}')
# An adb server left running for days found nothing and reached nothing on the network, while the Mac saw the phone
# (2026-12-20, 「Android WiFi ok」): once, a new server and a few seconds to look.
if [ -z "$found" ]; then
  "$ADB" kill-server >/dev/null 2>&1; "$ADB" start-server >/dev/null 2>&1; sleep 5
  found=$("$ADB" mdns services | awk '/_adb-tls-connect\._tcp/ {print $NF}' | sort -u)
fi
if [ -z "$found" ]; then
  echo "No phone offers wireless debugging on this network: turn on Wireless debugging on the phone (same Wi-Fi as this Mac)." >&2
  exit 1
fi
# A phone that turned Wireless debugging off and on again leaves its old port behind, offline.
"$ADB" devices | awk '$2=="offline" {print $1}' | while read -r gone; do "$ADB" disconnect "$gone" >/dev/null 2>&1 || true; done
for address in $found; do "$ADB" connect "$address"; done
"$ADB" devices -l
