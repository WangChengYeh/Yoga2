#!/bin/sh
# Mac app self-test: builds the app, opens it on the local build (or --live for
# the public site) and checks page, 3D scene, speech bridge, WebGPU, local AI
# and voice control inside the app's own WebKit view. Report:
# test-results/mac/self-test.json. Exit 1 if a check fails.
#   npm run build && mac/test.sh [--live] [--ai-model 0.5B]
set -e
cd "$(dirname "$0")/.."
MODEL=0.5B; URL=
while [ $# -gt 0 ]; do case "$1" in --live) URL=https://wangchengyeh.github.io/Yoga2/ ;; --ai-model) MODEL=$2; shift ;; esac; shift; done
./mac/build.sh >/dev/null
mkdir -p test-results/mac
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
STATUS=0
mac/build/Yoga2.app/Contents/MacOS/Yoga2 --self-test "$PWD/test-results/mac/self-test.json" --url "$URL" --ai-model "$MODEL" || STATUS=$?
echo "Report: test-results/mac/self-test.json"
exit $STATUS
