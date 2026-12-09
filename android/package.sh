#!/bin/sh
# Builds the Android app with everything inside: web files in the app, the AI
# model in an install-time asset pack. Outputs an AAB (Google Play) and a
# universal APK (direct install), both carrying the model.
#   android/package.sh [--model 1.5B] [--out dir]
# Signing: YOGA2_KEYSTORE, YOGA2_KEYSTORE_PASSWORD, YOGA2_KEY_ALIAS, YOGA2_KEY_PASSWORD
# (Play upload key); without them the debug key is used (not for Play).
set -e
cd "$(dirname "$0")/.."
MODEL=1.5B; OUT=android/build/out
while [ $# -gt 0 ]; do case "$1" in --model) MODEL=$2; shift ;; --out) OUT=$2; shift ;; esac; shift; done
# f32 build: runs on every WebGPU phone GPU (many, like the Pixel 4, have no 16-bit math).
ID="Qwen2.5-$MODEL-Instruct-q4f32_1-MLC"
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
export JAVA_HOME=${YOGA2_JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}; export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}
node scripts/prepare-app-ai.mjs --model "$MODEL" --half f32 >/dev/null
npm run build >/dev/null; git checkout -q public/models/student-v1.glb 2>/dev/null || true
WEB=android/app/src/main/assets/web; AI=android/aipack/src/main/assets/web/ai
rm -rf "$WEB" "$AI"; mkdir -p "$WEB" "$AI"
cp -R dist/. "$WEB/"
cp -R ".cache/app-ai/$ID/web-llm" ".cache/app-ai/$ID/lib" ".cache/app-ai/$ID/models" "$AI/"
cp ".cache/app-ai/$ID/manifest.json" "$AI/manifest.json"
sed -i '' "s/AI_MODEL = \"[^\"]*\"/AI_MODEL = \"$MODEL\"/" android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java
(cd android && ./gradlew -q bundleRelease)
mkdir -p "$OUT"
AAB="$OUT/Yoga2-$VERSION-android-$MODEL.aab"; cp android/app/build/outputs/bundle/release/app-release.aab "$AAB"
# Universal APK (all install-time packs merged) for direct install.
BT=.cache/bundletool.jar
[ -f "$BT" ] || curl -sL -o "$BT" https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar
SIGN=""
[ -n "$YOGA2_KEYSTORE" ] && SIGN="--ks=$YOGA2_KEYSTORE --ks-pass=env:YOGA2_KEYSTORE_PASSWORD --ks-key-alias=$YOGA2_KEY_ALIAS --key-pass=env:YOGA2_KEY_PASSWORD"
rm -f "$OUT/universal.apks"
java -jar "$BT" build-apks --bundle="$AAB" --output="$OUT/universal.apks" --mode=universal $SIGN >/dev/null
unzip -p "$OUT/universal.apks" universal.apk > "$OUT/Yoga2-$VERSION-android-$MODEL.apk"; rm -f "$OUT/universal.apks"
ls -lh "$OUT"/Yoga2-$VERSION-android-$MODEL.* | awk '{print $5, $9}'
