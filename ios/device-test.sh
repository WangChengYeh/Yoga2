#!/bin/sh
# The app's own checks on the person's iPhone, and how it holds up (the person, 2026-12-20: 「要測我的這台穩定度」):
# built and signed (team 9TB3JTL899), installed over Wi-Fi or USB, launched with --self-test and --rounds N (every level N
# times, as the menu's Tour), its log fetched each minute. The app gone before its report is written: a crash.
#   ios/device-test.sh [--rounds 3] [--no-build] [--installed] [--sound]      (no sound without --sound: scripts/quiet.sh)
# --installed: the build already on the phone, from TestFlight (the person, 2026-12-21: 「Flight test 要可以自動測試」). Nothing is
# built or installed; such a build's files cannot be read from outside the app, so it is launched with --report-to <host> and
# sends them to the host on this Mac (report-server/selftests.py), which keeps them in ~/Documents/Claude/runs/self-test/<run>/.
# Launching closes the app the person has open; nobody needs to touch the phone while it runs (it must stay unlocked or on
# the charger with the app allowed to run). Report: test-results/ios-device/ (stability-<time>.json, or .partial.json after a crash, the
# log, a picture a round, result.txt). Exit 1 when a check failed or the app was gone.
cd "$(dirname "$0")/.." || exit 2
ROUNDS=3; BUILD=1; ID=io.github.wangchengyeh.yoga2; OUT=test-results/ios-device
INSTALLED=; SOUND=
while [ $# -gt 0 ]; do case "$1" in --rounds) shift; ROUNDS=$1 ;; --no-build) BUILD= ;; --installed) BUILD=; INSTALLED=1 ;; --sound) SOUND=1 ;; esac; shift; done; MUTE=$(sh scripts/quiet.sh "$SOUND")
PHONE=$(xcrun devicectl list devices 2>/dev/null | grep physical | grep -E 'connected|available' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
[ -n "$PHONE" ] || { echo "FAIL: no iPhone connected to this Mac (Wi-Fi or USB)"; exit 1; }
if [ -n "$BUILD" ]; then ios/package.sh --device --team 9TB3JTL899 || { echo "FAIL: not built or not installed"; exit 1; }; fi
rm -rf "$OUT"; mkdir -p "$OUT"
fetch() { if [ -n "$INSTALLED" ]; then [ -s "$SENT/$1" ] && cp "$SENT/$1" "$OUT/$1"; else xcrun devicectl device copy from --device "$PHONE" --domain-type appDataContainer --domain-identifier "$ID" --source "Documents/$1" --destination "$OUT/$1" >/dev/null 2>&1; fi; }
crashes() { xcrun devicectl device info files --device "$PHONE" --domain-type systemCrashLogs 2>/dev/null | grep -oE '(Yoga2|JetsamEvent)-[0-9-]+\.ips' | sort; }
alive() { xcrun devicectl device info processes --device "$PHONE" 2>/dev/null | grep -q "Yoga2.app/Yoga2"; }
# A name of its own each run: what an earlier run left on the phone is never read as this one's.
RUN=stability-$(date +%Y%m%d-%H%M%S); REPORT_TO=
if [ -n "$INSTALLED" ]; then
  # The host's address now (it changes when its tunnel starts again): the branch report-url, as the app reads it (host.js).
  HOST=$(gh api 'repos/WangChengYeh/Yoga2/contents/report-url.json?ref=report-url' -q .content 2>/dev/null | base64 -d 2>/dev/null | python3 -c 'import json,sys; j=json.load(sys.stdin); print((j.get("urls") or [j.get("url")])[0])' 2>/dev/null)
  [ -n "$HOST" ] && curl -sf -H 'ngrok-skip-browser-warning: 1' "$HOST/api/status" >/dev/null || { echo "FAIL: the host (report-server) is not reachable at ${HOST:-?}"; exit 1; }
  SENT="${YOGA2_SELF_TEST_DIR:-$HOME/Documents/Claude/runs/self-test}/$RUN"; mkdir -p "$SENT"; REPORT_TO="--report-to $HOST"
  echo "The build on the phone (TestFlight); its files come to $SENT"
fi
crashes > "$OUT/crashes-before.txt"
echo "Launching on $PHONE: --rounds $ROUNDS"
# A locked phone cannot open the app: asked again every 20 s for 15 minutes, for the person to unlock it.
tries=0; until xcrun devicectl device process launch --device "$PHONE" --terminate-existing "$ID" --self-test "$RUN.json" --rounds "$ROUNDS" $MUTE $REPORT_TO > "$OUT/launch.txt" 2>&1; do
  tries=$((tries + 1)); grep -q Locked "$OUT/launch.txt" && [ $tries -lt 45 ] || { echo "FAIL: not launched"; cat "$OUT/launch.txt"; exit 1; }
  [ $tries = 1 ] && echo "The iPhone is locked: unlock it (and keep it unlocked); trying again every 20 s."; sleep 20
done
SHOWN=0; GONE=0; START=$(date +%s)
# Each half minute: is the app still there (cheap); once a minute its log. A copy of a file not written yet waits long, so
# the report is fetched only when the log says the run is over, or the app is gone.
while :; do
  sleep 30
  if alive; then GONE=0; else GONE=$((GONE + 1)); fi
  if [ $GONE -ge 2 ]; then echo "FAIL: the app is gone (a crash, or it was closed) after $(( ($(date +%s) - START) / 60 )) min"; fetch "$RUN.log"; fetch "$RUN.partial.json"
    # What iOS wrote down: the app's own crash, or the system taking memory back (JetsamEvent: which process, how large).
    crashes | comm -13 "$OUT/crashes-before.txt" - > "$OUT/crashes-new.txt"; for f in $(cat "$OUT/crashes-new.txt"); do echo "  iOS report: $f"; xcrun devicectl device copy from --device "$PHONE" --domain-type systemCrashLogs --source "$f" --destination "$OUT/$f" >/dev/null 2>&1; done
    [ -s "$OUT/crashes-new.txt" ] || echo "  no iOS report: closed by someone, or put in the background"; break; fi
  [ $(( ($(date +%s) - START) / 30 % 2 )) = 0 ] || continue
  fetch "$RUN.log" && { tail -n +$((SHOWN + 1)) "$OUT/$RUN.log"; SHOWN=$(wc -l < "$OUT/$RUN.log"); }
  grep -q "3D coach still drawing at the end" "$OUT/$RUN.log" 2>/dev/null && { sleep 5; fetch "$RUN.json"; [ -s "$OUT/$RUN.json" ] && break; }
done
for r in $(seq 1 "$ROUNDS"); do fetch "self-test-round-$r.png"; done; fetch self-test-end.png
python3 - "$OUT" "$GONE" "$RUN" <<'E'
import json, os, sys
out, gone, run = sys.argv[1], int(sys.argv[2]), sys.argv[3]
found = [p for p in (os.path.join(out, run + '.json'), os.path.join(out, run + '.partial.json')) if os.path.exists(p) and os.path.getsize(p)]
f = found[0] if found else None
r = json.load(open(f)) if f else {'checks': [], 'failed': 0}
lines = [f"{c['status'].upper():5} {c['name']}: {json.dumps(c['detail'], ensure_ascii=False)[:300]}" for c in r['checks']]
if gone: lines.append('FAIL  the app was gone before its report (a crash?)')
open(os.path.join(out, 'result.txt'), 'w').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
sys.exit(1 if gone or r.get('failed') else 0)
E
