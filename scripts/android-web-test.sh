#!/bin/sh
# The full test of the WEB version on the Android phone's Chromium (issue 338: 「在Android的系統上完整的測試
# Web版本」), with no one at the phone (the person, 2026-12-13: 「不需要人介入」):
#   - the phone over USB or Wi-Fi (scripts/android-wifi.sh finds it by mDNS); with two, ANDROID_SERIAL must name one;
#   - the screen kept on while powered (「改成USB 供電，螢幕跳暗，always on」), woken and unlocked (no lock code);
#   - this checkout's dist/ served from the Mac and reached on the phone as 127.0.0.1 (adb reverse): the
#     current code, not a web release (「不用卡web tag version」);
#   - Chromium (org.chromium.chrome, installed over USB once) opened on it, inspected, and
#     scripts/release-test.mjs --attach run there. The test says yes to the web model download and
#     taps once for full screen; nothing waits for a person.
#   scripts/android-web-test.sh [--issues]     (it builds dist/ itself, #2429)
set -eu
cd "$(dirname "$0")/.."
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
PORT=${PORT:-8777} DEVTOOLS=${DEVTOOLS:-9333}
pick() { "$ADB" devices | awk 'NR>1 && $2=="device" {print $1}'; }   # two test phones: never guess which one
SERIAL=${ANDROID_SERIAL:-$(pick)}
if [ -z "$SERIAL" ]; then scripts/android-wifi.sh >/dev/null 2>&1 || true; SERIAL=$(pick); fi
[ -n "$SERIAL" ] || { echo "No phone: no USB, and no Wi-Fi debugging found (turn on 無線偵錯 on the phone, same Wi-Fi)." >&2; exit 2; }
[ "$(echo "$SERIAL" | wc -l)" -eq 1 ] || { echo "More than one phone: name one with ANDROID_SERIAL:" >&2; echo "$SERIAL" >&2; exit 2; }
export ANDROID_SERIAL=$SERIAL
echo "phone: $SERIAL"
# Set once (it stays after a reboot); ColorOS refuses it over Wi-Fi and svc can hang there, so only when it is off.
if [ "$("$ADB" shell settings get global stay_on_while_plugged_in | tr -d '\r')" = 0 ]; then
  "$ADB" shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || echo "note: could not keep the screen on (connect USB once)" >&2
fi
"$ADB" shell input keyevent KEYCODE_WAKEUP
"$ADB" shell wm dismiss-keyguard >/dev/null 2>&1 || true
# Chromium is the tests' own browser. A phone without it (Pixel 7) is tested in its Chrome, where tabs may be someone's own.
PKG=org.chromium.chrome; "$ADB" shell pm path $PKG >/dev/null || PKG=com.android.chrome
"$ADB" shell pm path $PKG >/dev/null || { echo "Neither Chromium nor Chrome is on the phone." >&2; exit 2; }
npm run -s build   # always (#2429): a dist/ that was there could be yesterday's, and that is what was tested
# A server left by a run that was cut answers here with what is in its own folder: then nobody knows what was tested.
if nc -z 127.0.0.1 "$PORT" 2>/dev/null; then echo "Port $PORT on this machine is taken (a run that was cut?): lsof -nP -iTCP:$PORT -sTCP:LISTEN" >&2; exit 2; fi
# Served with no-store: the current code keeps the release's ?v=, so a cached copy would test old code.
node -e "const h=require('http'),f=require('fs'),p=require('path'),t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.m4a':'audio/mp4','.mp3':'audio/mpeg','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.svg':'image/svg+xml'};h.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';if(u.includes('..')){r.writeHead(400);return r.end();}f.readFile(p.join('dist',u),(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':t[p.extname(u)]||'application/octet-stream','cache-control':'no-store'});r.end(d);});}).listen($PORT,'127.0.0.1')" & SERVER=$!
. scripts/android-volume.sh; quiet_volume 0   # silent, put back however it ends (docs/RULES.md 9)
# After the run the browser is not left with the page and its AI running (#2429): the test's own tab closed (in Chrome the others are someone's), then the browser.
close_browser() { for id in $(curl -s "http://127.0.0.1:$DEVTOOLS/json" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{for(const t of JSON.parse(s))if(t.url.startsWith('http://127.0.0.1:$PORT/'))console.log(t.id)}catch{}})"); do curl -s "http://127.0.0.1:$DEVTOOLS/json/close/$id" >/dev/null; done; sleep 1; "$ADB" shell am force-stop $PKG; }
trap 'put_volume_back; close_browser; kill $SERVER 2>/dev/null; "$ADB" forward --remove tcp:$DEVTOOLS 2>/dev/null; "$ADB" reverse --remove tcp:$PORT 2>/dev/null; true' EXIT
"$ADB" reverse tcp:$PORT tcp:$PORT >/dev/null
# A clean browser each run (issue 381): every run's tab stayed open with its 3D and AI, until ColorOS
# killed Chromium for using over 4 GB of graphics memory (Athena: leak_type=GPU_LIMIT). The app, which
# holds its own AI, is stopped too. Neither deletes anything: the AI model stays in the browser's storage.
"$ADB" shell am force-stop $PKG; "$ADB" shell am force-stop io.github.wangchengyeh.yoga2 2>/dev/null
STAMP=$(date +%s)
"$ADB" shell am start -n $PKG/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d "http://127.0.0.1:$PORT/?t=$STAMP" >/dev/null
OK=""; for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  sleep 2; "$ADB" forward tcp:$DEVTOOLS localabstract:chrome_devtools_remote >/dev/null 2>&1 || continue
  curl -s "http://127.0.0.1:$DEVTOOLS/json" | grep -q "127.0.0.1:$PORT" && { OK=1; break; }
done
[ -n "$OK" ] || { echo "Chromium did not open the page for inspection." >&2; exit 1; }
# Close the tabs brought back from earlier runs; in Chrome only the tests' own (this address), never another tab.
for id in $(curl -s "http://127.0.0.1:$DEVTOOLS/json" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{for(const t of JSON.parse(s))if(t.type==='page'&&!t.url.includes('t=$STAMP')&&('$PKG'==='org.chromium.chrome'||t.url.startsWith('http://127.0.0.1:$PORT/')))console.log(t.id)})"); do curl -s "http://127.0.0.1:$DEVTOOLS/json/close/$id" >/dev/null; done
ATTACH_TAB="t=$STAMP" node scripts/release-test.mjs --attach=$DEVTOOLS "$@"
