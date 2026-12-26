#!/bin/sh
# Installs the packed app on an iPhone simulator and runs the app's own checks.
#   ios/test.sh [--sound] [--camera-people] [simulator name]      (default: iPhone 15 Pro; no sound without --sound: scripts/quiet.sh)
# --camera-people: only the drawn people in place of the camera (issue 1797; ios/device-test.sh says more).
# Two passes when Apple Intelligence answers (the simulator uses the Mac's): the app's own choice,
# then --no-system-ai so Gemma 4 runs too.
# Report: test-results/ios/self-test.json (+ self-test-scene.png, self-test-end.png)
set -e
cd "$(dirname "$0")/.."
SOUND=; [ "$1" = --sound ] && { SOUND=1; shift; }; PEOPLE=; [ "$1" = --camera-people ] && { PEOPLE=1; shift; }; MUTE=$(sh scripts/quiet.sh "$SOUND")
NAME=${1:-iPhone 15 Pro}
APP=ios/build/Build/Products/Release-iphonesimulator/Yoga2.app
UDID=$(xcrun simctl list devices available | grep -F "$NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
DATA=$(xcrun simctl get_app_container "$UDID" io.github.wangchengyeh.yoga2 data)/Documents
rm -f "$DATA"/self-test*
# The native AI reads its model from the app's models folder (Files → Yoga2 → models): link it there.
MODEL=.cache/models/gemma-4-E2B-it.litertlm
if [ -f "$MODEL" ]; then mkdir -p "$DATA/models"; [ -f "$DATA/models/$(basename "$MODEL")" ] || ln "$MODEL" "$DATA/models/" 2>/dev/null || cp "$MODEL" "$DATA/models/"; fi
echo "Running on $NAME ($UDID)"
mkdir -p test-results/ios
run() { # $1: report name, then launch arguments
  NAME_=$1; shift; rm -f "$DATA"/self-test*; SHOWN=0
  xcrun simctl terminate "$UDID" io.github.wangchengyeh.yoga2 2>/dev/null || true
  xcrun simctl launch "$UDID" io.github.wangchengyeh.yoga2 --self-test self-test.json $MUTE "$@" >/dev/null
  # The app exits when the report is written; show the checks as they come.
  for i in $(seq 1 2400); do
    [ -f "$DATA/self-test.log" ] && { NOW=$(wc -l < "$DATA/self-test.log"); sed -n "$((SHOWN+1)),$((NOW))p" "$DATA/self-test.log"; SHOWN=$NOW; } # counted first: a line written between the two was never shown
    [ -f "$DATA/self-test.json" ] && break
    # Begun with sound before midnight: at midnight it ends, it does not ring on (issue 2666).
    if [ -z "$MUTE" ] && [ $((i % 10)) = 0 ] && [ -n "$(sh scripts/quiet.sh 1 2>/dev/null)" ]; then xcrun simctl terminate "$UDID" io.github.wangchengyeh.yoga2 2>/dev/null || true; echo "FAIL: stopped at midnight, not finished: no sound from then on (scripts/quiet.sh)"; return 1; fi
    sleep 1
  done
  [ -f "$DATA/self-test.json" ] || { echo "FAIL: no report"; return 1; }
  cp "$DATA/self-test.json" "test-results/ios/$NAME_.json"; for f in "$DATA"/self-test-*.png; do [ -f "$f" ] && cp "$f" "test-results/ios/$NAME_-$(basename "$f" | sed 's/^self-test-//')"; done
  F=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))[\"failed\"])" "test-results/ios/$NAME_.json")
  echo "Report: test-results/ios/$NAME_.json ($F failed)"; [ "$F" = 0 ]
}
if [ -n "$PEOPLE" ]; then mkdir -p "$DATA/test-camera"; cp tests/fixtures/camera/*.jpg "$DATA/test-camera/"; run self-test-people --camera-people; exit; fi
FAILED=0
echo "== AI: the app's own choice (Apple Intelligence when it answers)"
run self-test || FAILED=1
if grep -q "本機 Apple 內建 AI" test-results/ios/self-test.json; then
  echo "== AI: Gemma 4 (--no-system-ai)"
  run self-test-gemma --no-system-ai || FAILED=1
fi
exit $FAILED
