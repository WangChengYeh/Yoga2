#!/bin/sh
# The upload key's password, kept in this Mac's keychain, so that a signed Android app can be made without typing it
# (the person, 2026-12-17: 「秘碼放鑰匙圈」). Once, at the Mac:
#   android/remember-key.sh path/to/yoga2-upload.jks
# macOS itself asks for the password (twice, not shown) and keeps it; here it is only tried on the keystore, and a wrong one
# is taken out again. After that android/package.sh --keystore … asks nothing on this Mac.
# Whoever can run programs as this user can then sign. To forget it:
#   security delete-generic-password -s yoga2-upload-keystore
set -e
KEYSTORE=${1:?"path to the keystore"}; ITEM=${YOGA2_KEYCHAIN_ITEM:-yoga2-upload-keystore}; ALIAS=${YOGA2_KEY_ALIAS:-upload}
[ -f "$KEYSTORE" ] || { echo "No keystore $KEYSTORE" >&2; exit 1; }
export PATH="${YOGA2_JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}/bin:$PATH"
echo "The keystore's password, twice (nothing is shown while you type):"
security add-generic-password -U -a "$ALIAS" -s "$ITEM" -l "Yoga2 Android upload key" -w
KEY=$(security find-generic-password -a "$ALIAS" -s "$ITEM" -w); export KEY
if keytool -list -keystore "$KEYSTORE" -alias "$ALIAS" -storepass:env KEY >/dev/null 2>&1; then echo "Right password: kept in the keychain."
else security delete-generic-password -a "$ALIAS" -s "$ITEM" >/dev/null 2>&1; echo "Not this keystore's password: nothing kept. Run it again." >&2; exit 1; fi
