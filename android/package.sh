#!/bin/sh
# Builds the Android app: web files in the app; the local AI runs in native code
# (LiteRT-LM) and downloads its model on first use (src/llm-models.json), so no
# model is inside. Outputs an AAB (Google Play) and a universal APK (direct install).
#   android/package.sh [--out dir] [--keystore path/to/yoga2-upload.jks]
# Google Play needs the upload key: --keystore (or YOGA2_KEYSTORE). The password is asked
# here without showing it (or YOGA2_KEYSTORE_PASSWORD); alias YOGA2_KEY_ALIAS, default
# "upload"; key password YOGA2_KEY_PASSWORD, default the same. Without a keystore the debug
# key is used: fine for direct install, refused by Google Play. The script prints which key
# signed the AAB.
set -e
cd "$(dirname "$0")/.."
OUT=android/build/out
while [ $# -gt 0 ]; do case "$1" in --out) OUT=$2; shift ;; --keystore) YOGA2_KEYSTORE=$2; shift ;; esac; shift; done
if [ -n "$YOGA2_KEYSTORE" ]; then
  [ -f "$YOGA2_KEYSTORE" ] || { echo "No keystore $YOGA2_KEYSTORE" >&2; exit 1; }
  if [ -z "$YOGA2_KEYSTORE_PASSWORD" ]; then
    printf 'Keystore password: ' >&2; stty -echo 2>/dev/null; read -r YOGA2_KEYSTORE_PASSWORD; stty echo 2>/dev/null; echo >&2
  fi
  YOGA2_KEY_ALIAS=${YOGA2_KEY_ALIAS:-upload}; YOGA2_KEY_PASSWORD=${YOGA2_KEY_PASSWORD:-$YOGA2_KEYSTORE_PASSWORD}
  export YOGA2_KEYSTORE YOGA2_KEYSTORE_PASSWORD YOGA2_KEY_ALIAS YOGA2_KEY_PASSWORD
fi
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
export JAVA_HOME=${YOGA2_JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}; export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}
npm run build >/dev/null; git checkout -q public/models/student-v1.glb 2>/dev/null || true
WEB=android/app/src/main/assets/web
rm -rf "$WEB"; mkdir -p "$WEB"
cp -R dist/. "$WEB/"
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
SIGNER=$(keytool -J-Duser.language=en -printcert -jarfile "$AAB" 2>/dev/null | sed -n 's/^Owner: //p' | head -1)
echo "AAB signed by: ${SIGNER:-unsigned}"
case "$SIGNER" in *"Android Debug"*) echo "  debug key: direct install only, not for Google Play (pass --keystore)" ;; esac
