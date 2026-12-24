#!/bin/sh
# 瘋狂測試 (the person, 2026-12-20: 「解完issue, 瘋狂測試, Android/ iPhone app / mac web 都要」「確保測試是可以執行的，不需要幫助」):
# everything, one after the other, with nobody at the computer. One Chrome at a time; nothing asks for a password or a tap.
#   scripts/all-test.sh            all of it (about an hour and a half)
#   scripts/all-test.sh web ios    only these parts: web, scenario, random, ios, android, mac
# Android: the phone when one is on USB or Wireless debugging (scripts/android-wifi.sh), else the emulator yoga2-test, started
# here and stopped after (nobody has to switch the phone's Wireless debugging on). iPhone: the simulator, never the person's phone.
# Writes test-results/all/summary.txt (one line a part: PASS / FAIL and its log) and exits 1 when a part failed.
cd "$(dirname "$0")/.." || exit 2
OUT=test-results/all; mkdir -p "$OUT"; : > "$OUT/summary.txt"
PARTS=${*:-web scenario random ios android mac}
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb; EMU=${ANDROID_HOME:-$HOME/Library/Android/sdk}/emulator/emulator
failed=0
part() { # $1: name, rest: the command
  name=$1; shift; log="$OUT/$name.log"; echo "== $name: $*"; start=$(date +%s)
  if "$@" > "$log" 2>&1; then r=PASS; else r=FAIL; failed=1; fi
  echo "$r $name ($(( $(date +%s) - start )) s) $log" | tee -a "$OUT/summary.txt"
}
want() { case " $PARTS " in *" $1 "*) return 0;; esac; return 1; }
want web && { part web-phone node scripts/release-test.mjs; part web-desktop node scripts/release-test.mjs --desktop; }
want scenario && part scenario node scripts/scenario.mjs
want random && part random node scripts/random-person.mjs --steps 60
want ios && part ios sh -c 'ios/package.sh && ios/test.sh'
if want android; then
  started=""
  if [ -z "$("$ADB" devices | sed 1d | grep -w device)" ]; then sh scripts/android-wifi.sh >/dev/null 2>&1 || true; fi
  if [ -z "$("$ADB" devices | sed 1d | grep -w device)" ]; then
    echo "No phone: the emulator yoga2-test"; "$EMU" -avd yoga2-test -no-window -no-audio -no-boot-anim -no-snapshot-save > "$OUT/emulator.log" 2>&1 &
    started=$!; "$ADB" wait-for-device; i=0; until [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] || [ $i -ge 180 ]; do sleep 2; i=$((i+1)); done
  fi
  part android sh -c 'android/package.sh --dev && android/test.sh'
  [ -n "$started" ] && { "$ADB" emu kill >/dev/null 2>&1 || kill "$started"; }
fi
want mac && part mac sh -c 'mac/package.sh && mac/test.sh --packed'
echo; cat "$OUT/summary.txt"; exit $failed
