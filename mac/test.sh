#!/bin/sh
# Mac app self-test: opens the app on the local build (or --live for the public
# site, or --packed for the offline app as released) and checks page, 3D scene,
# speech bridge, the native local AI and voice control inside the app's own WebKit
# view. The app runs sandboxed, as in the store. Report:
# test-results/mac/self-test.json. Exit 1 if a check fails.
#   npm run build && mac/test.sh [--live] [--model-file FILE] [--sound] [--remote [--hold SECONDS]]      (no sound without --sound: scripts/quiet.sh)
#   mac/package.sh && mac/test.sh --packed [--model-file path/to/gemma-4-E2B-it.litertlm]
# --remote runs 「讓 AI 操作」 alone (docs/REMOTE.md); --hold <seconds> keeps it on meanwhile for a client on this Mac, which finds the address, the key and the certificate
# in ~/Downloads/Yoga2-self-test/test-remote.json. macOS may ask whether Yoga2 may take connections from the network (the firewall): the test does not need it.
# Two passes when the Mac has Apple Intelligence: first the app's own choice (Apple's AI), then
# --no-system-ai so Gemma 4 runs too. --ai system or --ai gemma runs one pass.
# The AI model is a local file (default .cache/models/gemma-4-E2B-it.litertlm), linked into the
# app's models folder, so the test downloads nothing.
# The camera stays closed (macOS may hand over the iPhone nearby and wake it); --camera tests it too.
set -e
cd "$(dirname "$0")/.."
URL=; PACKED=; CAMERA=; REMOTE=; SOUND=; AI=both; NATIVE_MODEL=.cache/models/gemma-4-E2B-it.litertlm
while [ $# -gt 0 ]; do case "$1" in --live) URL=https://wangchengyeh.github.io/Yoga2/ ;; --packed) PACKED=1 ;; --model-file) NATIVE_MODEL=$2; shift ;; --ai) AI=$2; shift ;; --camera) CAMERA=--camera ;; --sound) SOUND=1 ;; --remote) REMOTE="--remote $REMOTE"; AI=system ;; --hold) REMOTE="$REMOTE --hold $2"; shift ;; esac; shift; done; MUTE=$(sh scripts/quiet.sh "$SOUND")
[ -n "$PACKED" ] || REMOTE_CHECK=1 ./mac/build.sh >/dev/null
mkdir -p test-results/mac
# The app clears its own page storage in a self-test and writes its report to
# ~/Downloads/Yoga2-self-test/. The only thing put in its container is the model file.
OUT="$HOME/Downloads/Yoga2-self-test"
# The native AI (NativeLLM.swift) reads its model from the app's models folder: link it there.
MODELS="$HOME/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support/models"
if [ -f "$NATIVE_MODEL" ]; then mkdir -p "$MODELS"; [ -f "$MODELS/$(basename "$NATIVE_MODEL")" ] || ln "$NATIVE_MODEL" "$MODELS/" 2>/dev/null || cp "$NATIVE_MODEL" "$MODELS/"; echo "Native AI model in the app's folder: $(basename "$NATIVE_MODEL")"
else echo "No native model $NATIVE_MODEL: the native AI check will fail (it is not downloaded in a self-test)"; fi
PORT_FILE=$(mktemp); node -e '
  const {createServer}=require("node:http"),{readFile,stat}=require("node:fs/promises"),{createReadStream}=require("node:fs"),{join,extname,basename}=require("node:path");
  const [portFile]=process.argv.slice(1);
  const types={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".wasm":"application/wasm"};
  const s=createServer(async(q,r)=>{let p=decodeURIComponent(new URL(q.url,"http://x").pathname);
    if(p.endsWith("/"))p+="index.html";
    try{const d=await readFile(join("dist",p));r.writeHead(200,{"content-type":types[extname(p)]||"application/octet-stream","cache-control":"no-store"});r.end(d);}catch{r.writeHead(404);r.end();}}).listen(0,"127.0.0.1",()=>require("node:fs").writeFileSync(portFile,String(s.address().port)));' "$PORT_FILE" &
SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT
for i in 1 2 3 4 5 6 7 8 9 10; do [ -s "$PORT_FILE" ] && break; sleep 0.3; done
BASE="http://127.0.0.1:$(cat "$PORT_FILE")/"
CRASHES="$HOME/Library/Logs/DiagnosticReports"
# Opened through LaunchServices (open -W), so macOS treats Yoga2 itself, not the
# shell, as the app using camera, microphone and speech. Progress goes to
# test-results/mac/self-test.log; a WebKit GPU process crash stops the test.
run_app() {
  mkdir -p "$OUT"; REPORT="$OUT/self-test.json"; LOG="$OUT/self-test.log"
  rm -f "$OUT"/self-test* test-results/mac/self-test.json test-results/mac/self-test-*.png
  BEFORE=$(ls "$CRASHES" 2>/dev/null | grep -c '^com.apple.WebKit.GPU' || true)
  open -n -W mac/build/Yoga2.app --args "$@" $MUTE &
  OPENER=$!; SHOWN=0; CRASHED=
  while kill -0 $OPENER 2>/dev/null; do
    sleep 2
    # Begun with sound before midnight: at midnight it ends, it does not ring on (issue 2666).
    if [ -z "$MUTE" ] && [ -n "$(sh scripts/quiet.sh 1 2>/dev/null)" ]; then pkill -f "Yoga2.app/Contents/MacOS/Yoga2 --self-test" || true; echo "FAIL: stopped at midnight, not finished: no sound from then on (scripts/quiet.sh)"; return 1; fi
    LINES=$( [ -f "$LOG" ] && wc -l < "$LOG" || echo 0); [ "$LINES" -gt "$SHOWN" ] && { sed -n "$((SHOWN+1)),${LINES}p" "$LOG"; SHOWN=$LINES; }
    NOW=$(ls "$CRASHES" 2>/dev/null | grep -c '^com.apple.WebKit.GPU' || true)
    if [ "$NOW" -gt "$BEFORE" ]; then CRASHED=1; echo "FAIL: WebKit's GPU process crashed (report in $CRASHES)"; pkill -f "Yoga2.app/Contents/MacOS/Yoga2 --self-test" || true; break; fi
  done
  wait $OPENER 2>/dev/null || true
  [ -z "$CRASHED" ] || return 1
  [ -f "$REPORT" ] || { echo "FAIL: no report"; return 1; }
  cp "$REPORT" test-results/mac/self-test.json; cp "$OUT"/self-test-*.png test-results/mac/ 2>/dev/null || true
  node -e 'const r=require(process.argv[1]);console.log("Report:");for(const c of r.checks)console.log(c.status.toUpperCase().padEnd(5),c.name,typeof c.detail==="string"?c.detail:JSON.stringify(c.detail));console.log(`${r.failed} failed, ${r.seconds} s, offline ${r.offline}, AI ${r.aiModel}`);process.exit(r.failed?1:0)' "$PWD/test-results/mac/self-test.json"
}
if [ -n "$PACKED" ]; then echo "Self-test of the packed app (offline files inside the app)"; WHERE=--offline
else [ -n "$URL" ] || URL=$BASE; echo "Self-test on $URL"; WHERE="--url $URL"; fi
FAILED=0
if [ "$AI" != gemma ]; then
  echo "== AI: the app's own choice (Apple Intelligence when it is on)"
  run_app --self-test self-test.json $WHERE $CAMERA $REMOTE || FAILED=1
  cp test-results/mac/self-test.json test-results/mac/self-test-system.json 2>/dev/null || true
  # Apple Intelligence off on this Mac: that pass already ran Gemma 4.
  grep -q '"aiModel" : "system"' test-results/mac/self-test.json 2>/dev/null || AI=system
fi
if [ "$AI" != system ]; then
  echo "== AI: Gemma 4 (--no-system-ai)"
  run_app --self-test self-test.json $WHERE $CAMERA --no-system-ai || FAILED=1
fi
exit $FAILED
