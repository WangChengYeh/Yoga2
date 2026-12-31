#!/bin/sh
# The app's own checks on the person's iPhone, and how it holds up (the person, 2026-12-20: 「要測我的這台穩定度」):
# built and signed (team 9TB3JTL899), installed over Wi-Fi or USB, launched with --self-test and --rounds N (every level N
# times, as the menu's Tour), its log fetched each minute. The app gone before its report is written: a crash.
#   ios/device-test.sh [--rounds 3] [--no-build] [--installed] [--camera-people] [--memory] [--sound]      (no sound without --sound: scripts/quiet.sh)
# --camera-people: no levels; drawn people (tests/fixtures/camera) in place of the camera's picture, one person must never be
# called two (issue 1797). About 4 minutes. Not with --installed: the pictures cannot be put into such a build.
# --memory: no levels; only whether the graphics memory comes back (docs/BUILD-TEST.md 「記憶體有沒有放掉」).
# --installed: the build already on the phone, from TestFlight (the person, 2026-12-21: 「Flight test 要可以自動測試」). Nothing is
# built or installed; such a build's files cannot be read from outside the app, so it is launched with --report-to <host> and
# sends them to the host on this Mac (report-server/selftests.py), which keeps them in ~/Documents/Claude/runs/self-test/<run>/.
# Launching closes the app the person has open; nobody needs to touch the phone while it runs (it must stay unlocked or on
# the charger with the app allowed to run). Report: test-results/ios-device/ (stability-<time>.json, or .partial.json after a crash, the
# log, a picture a round, result.txt). Exit 1 when a check failed, the app was gone or stood still while in front; exit 3 when the
# run could not be finished through no fault of the app (NOT FINISHED). The phone may be used meanwhile (the person, 2026-12-25:
# 「那个 iPhone 有时候就是要移动啊」「这些都算正常的啊」): put in the background the app is halted by iOS, the log says so (EVENT), no time
# limit runs, and it goes on when the app is in front again.
cd "$(dirname "$0")/.." || exit 2
ROUNDS=3; BUILD=1; ID=io.github.wangchengyeh.yoga2; OUT=test-results/ios-device
INSTALLED=; SOUND=; PEOPLE=; MEMORY=
while [ $# -gt 0 ]; do case "$1" in --rounds) shift; ROUNDS=$1 ;; --no-build) BUILD= ;; --installed) BUILD=; INSTALLED=1 ;; --sound) SOUND=1 ;; --camera-people) PEOPLE=--camera-people; ROUNDS=0 ;; --memory) MEMORY=--memory; ROUNDS=0 ;; esac; shift; done; MUTE=$(sh scripts/quiet.sh "$SOUND")
PHONE=$(xcrun devicectl list devices 2>/dev/null | grep physical | grep -E 'connected|available' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
[ -n "$PHONE" ] || { echo "FAIL: no iPhone connected to this Mac (Wi-Fi or USB)"; exit 1; }
if [ -n "$BUILD" ]; then ios/package.sh --device --team 9TB3JTL899 || { echo "FAIL: not built or not installed"; exit 1; }; fi
rm -rf "$OUT"; mkdir -p "$OUT"
fetch() { if [ -n "$INSTALLED" ]; then [ -s "$SENT/$1" ] && cp "$SENT/$1" "$OUT/$1"; else xcrun devicectl device copy from --device "$PHONE" --domain-type appDataContainer --domain-identifier "$ID" --source "Documents/$1" --destination "$OUT/$1" >/dev/null 2>&1; fi; }
crashes() { xcrun devicectl device info files --device "$PHONE" --domain-type systemCrashLogs 2>/dev/null | grep -oE '(Yoga2|JetsamEvent)-[0-9-]+\.ips' | sort; }
# 0 the app is there, 1 it is not, 2 the phone gives no answer (unplugged, out of Wi-Fi): that says nothing about the app.
alive() { LISTED=$(xcrun devicectl device info processes --device "$PHONE" 2>/dev/null) && [ -n "$LISTED" ] || return 2; case "$LISTED" in *Yoga2.app/Yoga2*) return 0 ;; esac; return 1; }
# The last thing the log says happened to the app: "background", "foreground after 40 s", "locked" …
last_event() { grep '^EVENT ' "$OUT/$RUN.log" 2>/dev/null | grep -E ' (background|foreground.*)$' | tail -1 | cut -d' ' -f3; }
TICK=${YOGA2_TICK:-30}   # seconds between two looks (the unit test's are shorter)
# A name of its own each run: what an earlier run left on the phone is never read as this one's.
RUN=stability-$(date +%Y%m%d-%H%M%S); REPORT_TO=
if [ -n "$INSTALLED" ]; then
  # The host's address now (it changes when its tunnel starts again): the branch report-url, as the app reads it (host.js).
  HOST=$(gh api 'repos/WangChengYeh/Yoga2/contents/report-url.json?ref=report-url' -q .content 2>/dev/null | base64 -d 2>/dev/null | python3 -c 'import json,sys; j=json.load(sys.stdin); print((j.get("urls") or [j.get("url")])[0])' 2>/dev/null)
  [ -n "$HOST" ] && curl -sf -H 'ngrok-skip-browser-warning: 1' "$HOST/api/status" >/dev/null || { echo "FAIL: the host (report-server) is not reachable at ${HOST:-?}"; exit 1; }
  SENT="${YOGA2_SELF_TEST_DIR:-$HOME/Documents/Claude/runs/self-test}/$RUN"; mkdir -p "$SENT"; REPORT_TO="--report-to $HOST"
  echo "The build on the phone (TestFlight); its files come to $SENT"
fi
if [ -n "$PEOPLE" ]; then
  [ -z "$INSTALLED" ] || { echo "FAIL: --camera-people needs a build put on the phone from here"; exit 1; }
  for f in tests/fixtures/camera/*.jpg; do xcrun devicectl device copy to --device "$PHONE" --domain-type appDataContainer --domain-identifier "$ID" --source "$f" --destination "Documents/test-camera/$(basename "$f")" >/dev/null || { echo "FAIL: $f did not get to the phone"; exit 1; }; done
fi
crashes > "$OUT/crashes-before.txt"
echo "Launching on $PHONE: --rounds $ROUNDS"
# A locked phone cannot open the app: asked again every 20 s for 15 minutes, for the person to unlock it.
tries=0; until xcrun devicectl device process launch --device "$PHONE" --terminate-existing "$ID" --self-test "$RUN.json" --rounds "$ROUNDS" $PEOPLE $MUTE $REPORT_TO $MEMORY > "$OUT/launch.txt" 2>&1; do
  tries=$((tries + 1)); grep -q Locked "$OUT/launch.txt" && [ $tries -lt 45 ] || { echo "FAIL: not launched"; cat "$OUT/launch.txt"; exit 1; }
  [ $tries = 1 ] && echo "The iPhone is locked: unlock it (and keep it unlocked); trying again every 20 s."; sleep 20
done
SHOWN=0; GONE=0; SILENT=0; STILL=0; LOOK=0; ENDED=; START=$(date +%s)
show() { fetch "$RUN.log" && { tail -n +$((SHOWN + 1)) "$OUT/$RUN.log"; SHOWN=$(wc -l < "$OUT/$RUN.log"); }; }
minutes() { echo $(( ($(date +%s) - START) / 60 )); }
# Each half minute: is the app still there (cheap); once a minute its log. A copy of a file not written yet waits long, so
# the report is fetched only when the log says the run is over, or the app is gone.
while :; do
  sleep "$TICK"; LOOK=$((LOOK + 1))
  alive; case $? in 0) GONE=0; SILENT=0 ;; 1) GONE=$((GONE + 1)); SILENT=0 ;; 2) SILENT=$((SILENT + 1)); [ $SILENT = 2 ] && echo "  the phone gives no answer (unplugged, out of Wi-Fi?): the test goes on there, looking again" ;; esac
  if [ $SILENT -ge 120 ]; then ENDED="NOT FINISHED: the phone gave no answer for an hour; its results are on the phone (Documents/$RUN.log)"; echo "$ENDED"; break; fi
  if [ $GONE -ge 2 ]; then show; fetch "$RUN.partial.json"
    # What iOS wrote down: the app's own crash, or the system taking memory back (JetsamEvent: which process, how large).
    crashes | comm -13 "$OUT/crashes-before.txt" - > "$OUT/crashes-new.txt"; for f in $(cat "$OUT/crashes-new.txt"); do echo "  iOS report: $f"; xcrun devicectl device copy from --device "$PHONE" --domain-type systemCrashLogs --source "$f" --destination "$OUT/$f" >/dev/null 2>&1; done
    if [ "$(last_event)" = background ] && ! grep -q '^Yoga2-' "$OUT/crashes-new.txt"; then ENDED="NOT FINISHED: closed after $(minutes) min while in the background (the phone was in use): no fault of the app, run it again"
    else ENDED="FAIL: the app is gone (a crash, or it was closed) after $(minutes) min"; [ -s "$OUT/crashes-new.txt" ] || echo "  no iOS report: closed by someone"; fi
    echo "$ENDED"; break; fi
  [ $((LOOK % 2)) = 0 ] && [ $SILENT = 0 ] || continue
  show
  # In front and not moving: the log's last word is STUCK (and its stack) for five looks. In the background nothing is written: that is no fault.
  if [ -n "$(awk '/^STUCK /{s=1;next} /^  [0-9]+ /{next} NF{s=0} END{if(s)print 1}' "$OUT/$RUN.log" 2>/dev/null)" ]; then STILL=$((STILL + 1)); else STILL=0; fi
  if [ $STILL -ge 5 ]; then ENDED="FAIL: the app stands still while in front (STUCK in the log: where)"; echo "$ENDED"; fetch "$RUN.partial.json"; break; fi
  grep -q "3D coach still drawing at the end" "$OUT/$RUN.log" 2>/dev/null && { sleep 5; fetch "$RUN.json"; [ -s "$OUT/$RUN.json" ] && break; }
done
r=1; while [ $r -le "$ROUNDS" ]; do fetch "self-test-round-$r.png"; r=$((r + 1)); done; [ -z "$PEOPLE" ] || for n in one-dog-near-luna two-standing; do fetch "self-test-camera-$n.png"; done; fetch self-test-end.png
python3 - "$OUT" "$ENDED" "$RUN" <<'E'
import json, os, sys
out, ended, run = sys.argv[1:4]
found = [p for p in (os.path.join(out, run + '.json'), os.path.join(out, run + '.partial.json')) if os.path.exists(p) and os.path.getsize(p)]
f = found[0] if found else None
r = json.load(open(f)) if f else {'checks': [], 'failed': 0}
lines = [f"{c['status'].upper():5} {c['name']}: {json.dumps(c['detail'], ensure_ascii=False)[:300]}" for c in r['checks']]
log = os.path.join(out, run + '.log')
if os.path.exists(log): lines += [l.rstrip() for l in open(log, errors='replace') if l.startswith(('EVENT ', 'STUCK '))]
if ended: lines.append(ended)
open(os.path.join(out, 'result.txt'), 'w').write('\n'.join(lines) + '\n'); print('\n'.join(lines))
sys.exit(1 if ended.startswith('FAIL') or r.get('failed') else 3 if ended else 0)
E
