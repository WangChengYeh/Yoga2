#!/bin/sh
# Mac app self-test: opens the app on the local build (or --live for the public
# site, or --packed for the offline app as released) and checks page, 3D scene,
# speech bridge, WebGPU, local AI and voice control inside the app's own WebKit
# view. The app runs sandboxed, as in the store. Report:
# test-results/mac/self-test.json. Exit 1 if a check fails.
#   npm run build && mac/test.sh [--live] [--ai-model 0.5B]
#   mac/package.sh && mac/test.sh --packed [--model-file path/to/gemma-4-E2B-it-web.litertlm]
# The AI model is a local file put in the app's models folder (default .cache/models/), as a
# person can do by hand, so the test downloads nothing.
set -e
cd "$(dirname "$0")/.."
MODEL=0.5B; URL=; PACKED=; MODEL_FILE=.cache/models/gemma-4-E2B-it-web.litertlm
while [ $# -gt 0 ]; do case "$1" in --live) URL=https://wangchengyeh.github.io/Yoga2/ ;; --packed) PACKED=1 ;; --ai-model) MODEL=$2; shift ;; --model-file) MODEL_FILE=$2; shift ;; esac; shift; done
[ -n "$PACKED" ] || ./mac/build.sh >/dev/null
mkdir -p test-results/mac
CONTAINER="$HOME/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/Application Support"
# Each run starts like a fresh install: no page storage left from an earlier run (it keeps a
# remembered AI failure, which would skip the AI).
rm -rf "$HOME/Library/Containers/io.github.wangchengyeh.yoga2.mac/Data/Library/WebKit/WebsiteData"
# The model file goes in by hard link (same disk: no 2 GB copy; the sandboxed app can read it).
mkdir -p "$CONTAINER/models"; rm -f "$CONTAINER"/models/*.litertlm
if [ -f "$MODEL_FILE" ]; then ln -f "$MODEL_FILE" "$CONTAINER/models/" 2>/dev/null || cp "$MODEL_FILE" "$CONTAINER/models/"; echo "AI model from the local file $MODEL_FILE"
else echo "No model file $MODEL_FILE: the AI check will fail offline (pass --model-file)"; fi
CRASHES="$HOME/Library/Logs/DiagnosticReports"
# Opened through LaunchServices (open -W), so macOS treats Yoga2 itself, not the
# shell, as the app using camera, microphone and speech. Progress goes to
# test-results/mac/self-test.log; a WebKit GPU process crash stops the test.
run_app() {
  REPORT="$CONTAINER/self-test.json"; LOG="$CONTAINER/self-test.log"
  rm -f "$REPORT" "$LOG" "$CONTAINER"/self-test-*.png test-results/mac/self-test.json test-results/mac/self-test-*.png
  BEFORE=$(ls "$CRASHES" 2>/dev/null | grep -c '^com.apple.WebKit.GPU' || true)
  open -n -W mac/build/Yoga2.app --args "$@" &
  OPENER=$!; SHOWN=0; CRASHED=
  while kill -0 $OPENER 2>/dev/null; do
    sleep 2
    LINES=$( [ -f "$LOG" ] && wc -l < "$LOG" || echo 0); [ "$LINES" -gt "$SHOWN" ] && { sed -n "$((SHOWN+1)),${LINES}p" "$LOG"; SHOWN=$LINES; }
    NOW=$(ls "$CRASHES" 2>/dev/null | grep -c '^com.apple.WebKit.GPU' || true)
    if [ "$NOW" -gt "$BEFORE" ]; then CRASHED=1; echo "FAIL: WebKit's GPU process crashed (report in $CRASHES)"; pkill -f "Yoga2.app/Contents/MacOS/Yoga2 --self-test" || true; break; fi
  done
  wait $OPENER 2>/dev/null || true
  [ -z "$CRASHED" ] || return 1
  [ -f "$REPORT" ] || { echo "FAIL: no report"; return 1; }
  cp "$REPORT" test-results/mac/self-test.json; cp "$CONTAINER"/self-test-*.png test-results/mac/ 2>/dev/null || true
  node -e 'const r=require(process.argv[1]);console.log("Report:");for(const c of r.checks)console.log(c.status.toUpperCase().padEnd(5),c.name,typeof c.detail==="string"?c.detail:JSON.stringify(c.detail));console.log(`${r.failed} failed, ${r.seconds} s, offline ${r.offline}, AI ${r.aiModel}`);process.exit(r.failed?1:0)' "$PWD/test-results/mac/self-test.json"
}
if [ -n "$PACKED" ]; then
  echo "Self-test of the packed app (offline files inside the app)"
  run_app --self-test self-test.json --offline; exit $?
fi
if [ -z "$URL" ]; then
  PORT_FILE=$(mktemp); node -e '
    const {createServer}=require("node:http"),{readFile}=require("node:fs/promises"),{join,extname}=require("node:path");
    const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",".wasm":"application/wasm"};
    const s=createServer(async(q,r)=>{let p=decodeURIComponent(new URL(q.url,"http://x").pathname);if(p.endsWith("/"))p+="index.html";
      try{const d=await readFile(join("dist",p));r.writeHead(200,{"content-type":types[extname(p)]||"application/octet-stream","cache-control":"no-store"});r.end(d);}catch{r.writeHead(404);r.end();}}).listen(0,"127.0.0.1",()=>require("node:fs").writeFileSync(process.argv[1],String(s.address().port)));' "$PORT_FILE" &
  SERVER=$!; trap 'kill $SERVER 2>/dev/null' EXIT
  for i in 1 2 3 4 5 6 7 8 9 10; do [ -s "$PORT_FILE" ] && break; sleep 0.3; done
  URL="http://127.0.0.1:$(cat "$PORT_FILE")/"
fi
echo "Self-test on $URL with AI $MODEL"
run_app --self-test self-test.json --url "$URL" --ai-model "$MODEL"; exit $?
