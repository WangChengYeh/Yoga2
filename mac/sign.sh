#!/bin/sh
# Signs the packed app for distribution. Needs an Apple Developer account
# (certificates in this Mac's keychain); nothing secret is kept in the repo.
#
# Direct download (GitHub Release), notarized by Apple:
#   MAC_SIGN_ID="Developer ID Application: NAME (TEAMID)" MAC_NOTARY_PROFILE=yoga2 mac/sign.sh developer-id
#   (once: xcrun notarytool store-credentials yoga2 --apple-id ... --team-id ...)
# Mac App Store (upload the .pkg with Transporter):
#   MAC_SIGN_ID="Apple Distribution: NAME (TEAMID)" MAC_INSTALLER_ID="3rd Party Mac Developer Installer: NAME (TEAMID)" \
#   MAC_PROFILE=path/to/Yoga2.provisionprofile mac/sign.sh app-store
set -e
cd "$(dirname "$0")/.."
MODE=$1; APP=mac/build/Yoga2.app
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
[ -f "$APP/Contents/Resources/web/index.html" ] || { echo "Pack first: mac/package.sh"; exit 1; }
[ -n "$MAC_SIGN_ID" ] || { echo "Set MAC_SIGN_ID (security find-identity -v -p codesigning)"; exit 1; }
# Everything inside first, by the same identity, then the app round it: Apple refuses an app whose library is signed by someone else.
inside() { for f in "$APP"/Contents/Frameworks/*; do codesign --force --options runtime --timestamp --sign "$MAC_SIGN_ID" "$f"; done; }
case "$MODE" in
  developer-id)
    inside; codesign --force --options runtime --timestamp --entitlements mac/Yoga2.entitlements --sign "$MAC_SIGN_ID" "$APP"
    codesign --verify --strict --verbose=2 "$APP"
    ZIP=mac/build/Yoga2-$VERSION-mac-notarize.zip; ditto -c -k --keepParent "$APP" "$ZIP"
    xcrun notarytool submit "$ZIP" --keychain-profile "${MAC_NOTARY_PROFILE:?set MAC_NOTARY_PROFILE}" --wait
    xcrun stapler staple "$APP"
    spctl --assess --type execute --verbose "$APP"
    rm -f "$ZIP"; echo "Signed and notarized: $APP (zip it again with mac/package.sh's ditto line)";;
  app-store)
    [ -f "$MAC_PROFILE" ] || { echo "Set MAC_PROFILE to the Mac App Store provisioning profile"; exit 1; }
    cp "$MAC_PROFILE" "$APP/Contents/embedded.provisionprofile"
    inside; codesign --force --options runtime --timestamp --entitlements mac/Yoga2.entitlements --sign "$MAC_SIGN_ID" "$APP"
    PKG=mac/build/Yoga2-$VERSION-mac-app-store.pkg
    productbuild --component "$APP" /Applications --sign "${MAC_INSTALLER_ID:?set MAC_INSTALLER_ID}" "$PKG"
    echo "Upload with Transporter: $PKG";;
  *) echo "usage: mac/sign.sh developer-id|app-store"; exit 2;;
esac
