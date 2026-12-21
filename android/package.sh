#!/bin/sh
# Builds the Android app: web files in the app; the local AI runs in native code
# (LiteRT-LM) and downloads its model on first use (src/devices/ai/llm-models.json), so no
# model is inside. Outputs an AAB (Google Play) and a universal APK (direct install).
#   android/package.sh [--out dir] [--keystore path/to/yoga2-upload.jks] [--dev]
# Google Play needs the upload key: --keystore (or YOGA2_KEYSTORE). The password is asked
# here without showing it, unless android/remember-key.sh put it in the keychain (or YOGA2_KEYSTORE_PASSWORD); alias YOGA2_KEY_ALIAS, default
# "upload"; key password YOGA2_KEY_PASSWORD, default the same. Without a keystore the debug
# key is used: fine for direct install, refused by Google Play. The script prints which key
# signed the AAB.
set -e
cd "$(dirname "$0")/.."
OUT=android/build/out
DEV=
while [ $# -gt 0 ]; do case "$1" in --out) OUT=$2; shift ;; --keystore) YOGA2_KEYSTORE=$2; shift ;; --dev) DEV=1 ;; esac; shift; done
if [ -n "$YOGA2_KEYSTORE" ]; then
  [ -f "$YOGA2_KEYSTORE" ] || { echo "No keystore $YOGA2_KEYSTORE" >&2; exit 1; }
  # Kept in this Mac's keychain (android/remember-key.sh): nobody has to type it.
  if [ -z "$YOGA2_KEYSTORE_PASSWORD" ] && command -v security >/dev/null 2>&1; then
    YOGA2_KEYSTORE_PASSWORD=$(security find-generic-password -a "${YOGA2_KEY_ALIAS:-upload}" -s "${YOGA2_KEYCHAIN_ITEM:-yoga2-upload-keystore}" -w 2>/dev/null || true)
  fi
  if [ -z "$YOGA2_KEYSTORE_PASSWORD" ]; then
    printf 'Keystore password: ' >&2; stty -echo 2>/dev/null; read -r YOGA2_KEYSTORE_PASSWORD; stty echo 2>/dev/null; echo >&2
  fi
  YOGA2_KEY_ALIAS=${YOGA2_KEY_ALIAS:-upload}; YOGA2_KEY_PASSWORD=${YOGA2_KEY_PASSWORD:-$YOGA2_KEYSTORE_PASSWORD}
  export YOGA2_KEYSTORE YOGA2_KEYSTORE_PASSWORD YOGA2_KEY_ALIAS YOGA2_KEY_PASSWORD
fi
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
export JAVA_HOME=${YOGA2_JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}; export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}
npm run build >/dev/null
# Speech recognition inside the app (sherpa-onnx, Apache-2.0) for phones with no recognition
# service (Chinese ROMs without Google). Fetched once into .cache, checked, never in git.
fetch() { # $1 url, $2 file, $3 sha256
  [ -f "$2" ] && [ "$(shasum -a 256 "$2" | cut -d' ' -f1)" = "$3" ] && return 0
  curl -sfL -o "$2.part" "$1" && [ "$(shasum -a 256 "$2.part" | cut -d' ' -f1)" = "$3" ] && mv "$2.part" "$2" || { echo "download failed or changed: $1" >&2; rm -f "$2.part"; exit 1; }
}
mkdir -p .cache android/app/libs
SHERPA=https://github.com/k2-fsa/sherpa-onnx/releases/download
fetch $SHERPA/v2.0.4/sherpa-onnx-static-link-onnxruntime-2.0.4.aar .cache/sherpa-onnx-2.0.4.aar 0a8a733aeec4da28f0a22375606ee1c7d8b9c7125babd707a9a0d4e3a3975087
fetch $SHERPA/asr-models/sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01.tar.bz2 .cache/asr-zh-small-ctc-int8.tar.bz2 b3b309f7ce4a737195fcc6963ea19b0653a7d3401580af5ae0d3e284cbb71f0b
cp .cache/sherpa-onnx-2.0.4.aar android/app/libs/sherpa-onnx.aar
ASR=android/app/src/main/assets/asr; rm -rf "$ASR"; mkdir -p "$ASR"
tar xjf .cache/asr-zh-small-ctc-int8.tar.bz2 -C "$ASR" '*/model.int8.onnx' '*/tokens.txt'
mv "$ASR"/*/model.int8.onnx "$ASR"/*/tokens.txt "$ASR"/; rmdir "$ASR"/*/
WEB=android/app/src/main/assets/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -RL dist/. "$WEB/"   # -L: a linked file (a model kept in a cache) goes in as the file
# The AI runs in native code here (NativeLLM.kt), so the browser's copy of LiteRT-LM (four .wasm files, 125 MB)
# is never loaded: left out, the app is that much smaller to download and to keep.
rm -rf "$WEB/vendor/litert-lm/wasm"
# --dev: the dev version only (app id io.github.wangchengyeh.yoga2.dev, 「Yoga2 Dev」, debug key): it installs beside
# the signed one. No AAB (Google Play takes only the signed one).
if [ -n "$DEV" ]; then
  (cd android && ./gradlew -q assembleDebug)
  mkdir -p "$OUT"; cp android/app/build/outputs/apk/debug/app-debug.apk "$OUT/Yoga2-$VERSION-android-dev.apk"
  ls -lh "$OUT/Yoga2-$VERSION-android-dev.apk" | awk '{print $5, $9}'
  exit 0
fi
(cd android && ./gradlew -q bundleRelease)
mkdir -p "$OUT"
AAB="$OUT/Yoga2-$VERSION-android.aab"; cp android/app/build/outputs/bundle/release/app-release.aab "$AAB"
# Universal APK (all install-time packs merged) for direct install.
BT=.cache/bundletool.jar
[ -f "$BT" ] || curl -sL -o "$BT" https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar
SIGN=""
# bundletool takes passwords only as pass: or file:; a private temporary file keeps them off
# the command line (ps) and is removed when the script ends.
if [ -n "$YOGA2_KEYSTORE" ]; then
  PW=$(mktemp -d); chmod 700 "$PW"; trap 'rm -rf "$PW"' EXIT
  (umask 077; printf '%s' "$YOGA2_KEYSTORE_PASSWORD" > "$PW/ks"; printf '%s' "$YOGA2_KEY_PASSWORD" > "$PW/key")
  SIGN="--ks=$YOGA2_KEYSTORE --ks-pass=file:$PW/ks --ks-key-alias=$YOGA2_KEY_ALIAS --key-pass=file:$PW/key"
fi
rm -f "$OUT/universal.apks"
java -jar "$BT" build-apks --bundle="$AAB" --output="$OUT/universal.apks" --mode=universal $SIGN >/dev/null
unzip -p "$OUT/universal.apks" universal.apk > "$OUT/Yoga2-$VERSION-android.apk"; rm -f "$OUT/universal.apks"
ls -lh "$OUT"/Yoga2-$VERSION-android.* | awk '{print $5, $9}'
# Which key signed the AAB (Google Play refuses the debug key).
# #1670 (5): keytool is often not on PATH (Homebrew's openjdk is keg-only); without it, openssl reads the certificate.
KEYTOOL=$(sh android/find-keytool.sh)
if [ -n "$KEYTOOL" ]; then
  SIGNER=$("$KEYTOOL" -J-Duser.language=en -printcert -jarfile "$AAB" 2>/dev/null | sed -n 's/^Owner: //p' | head -1)
elif command -v openssl >/dev/null 2>&1; then
  CERT=$(unzip -Z1 "$AAB" 2>/dev/null | grep -E '^META-INF/[^/]+\.(RSA|EC|DSA)$' | head -1)
  SIGNER=""; [ -n "$CERT" ] && SIGNER=$(unzip -p "$AAB" "$CERT" | openssl pkcs7 -inform DER -print_certs -noout 2>/dev/null | sed -n 's/^subject= *//p' | head -1)
elif [ -n "$YOGA2_KEYSTORE" ]; then
  echo "FAIL: neither keytool nor openssl found, so the AAB's signer cannot be checked; set JAVA_HOME to a JDK" >&2; exit 1
else
  SIGNER=""   # no --keystore: the AAB can only be debug-signed and is dropped below
fi
echo "AAB signed by: ${SIGNER:-unsigned}"
# #1580: the debug key only by choice. A keystore asked for that still signed with the debug key is an error; without one the
# AAB (the Google Play file) is not kept, so a debug-signed one can never be uploaded by mistake. The APK stays for direct install.
case "$SIGNER" in
  *"Android Debug"*|"")
    if [ -n "$YOGA2_KEYSTORE" ]; then echo "FAIL: --keystore was given but the AAB is signed by ${SIGNER:-nothing}" >&2; exit 1; fi
    rm -f "$AAB"; echo "  debug key: APK for direct install only; no AAB (Google Play needs --keystore)" ;;
esac
