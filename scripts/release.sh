#!/bin/sh
# Release flow. Every update of the web site goes through it, with a new version number
# (GitHub Pages publishes main; the version stamps every file so no stale code mixes in).
# Dry run by default: tests, builds and packs everything and stops
# before anything public. --publish then commits the version, tags, pushes and
# creates the GitHub Release with the app files.
#   scripts/release.sh 0.12.0              # everything except publishing
#   scripts/release.sh 0.12.0 --publish    # same, then tag + push + GitHub Release
# Options: --keystore path/to/yoga2-upload.jks (Android signed with the Google Play upload
# key; asks its password, so the person runs it), --skip-qa (skip the voice-AI model test; it reads the model from
# .cache/models/, no download). No app carries an AI model: each
# downloads Gemma 4 E2B after install.
# Stops at the first failure; nothing is published unless every step passed.
set -e
cd "$(dirname "$0")/.."
VERSION=$1; shift || true
[ -n "$VERSION" ] || { echo "usage: scripts/release.sh X.Y.Z [--publish] [--skip-qa]"; exit 2; }
PUBLISH=; QA=1; KEYSTORE=
while [ $# -gt 0 ]; do case "$1" in --publish) PUBLISH=1 ;; --skip-qa) QA= ;; --keystore) KEYSTORE=$2; shift ;; esac; shift; done
OUT=release/v$VERSION; mkdir -p "$OUT"
step() { echo; echo "== $*"; }

step "1. Clean tree on main"
[ -z "$(git status --porcelain -- src tests scripts mac android windows package.json CHANGELOG.md)" ] || { git status --short; echo "Commit or stash first."; exit 1; }
[ -n "$PUBLISH" ] && [ "$(git branch --show-current)" != main ] && { echo "Publish from main."; exit 1; }
grep -q "^## v$VERSION" CHANGELOG.md || { echo "CHANGELOG.md has no '## v$VERSION' section."; exit 1; }

step "2. Version $VERSION"
npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null

step "3. Unit tests"
npm test 2>&1 | grep -E "^# (tests|pass|fail)" | tee "$OUT/unit-tests.txt"
grep -q "^# fail 0" "$OUT/unit-tests.txt"

step "4. Web build"
npm run build >/dev/null
git checkout -q public/models/student-v1.glb 2>/dev/null || true

if [ -n "$QA" ]; then
  step "5. Voice AI test (real app, real models)"
  node scripts/run-voice-ai-qa.mjs --models web --out "$OUT/voice-ai" | tail -6
  cp "$OUT/voice-ai/SUMMARY.md" docs/voice-ai-results.md
fi

step "6. Mac app and its self-test"
mac/package.sh | tail -1
mac/test.sh --packed
cp test-results/mac/self-test.json "$OUT/mac-self-test.json"
MAC_ZIP=mac/build/Yoga2-$VERSION-mac.zip; cp "$MAC_ZIP" "$OUT/"

if [ -x android/package.sh ]; then
  step "7. Android"
  android/package.sh --out "$OUT" ${KEYSTORE:+--keystore "$KEYSTORE"}
  [ -n "$PUBLISH" ] && [ -z "$KEYSTORE" ] && { echo "Publishing needs --keystore: the Android files would carry the debug key."; exit 1; }
  ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
  if "$ADB" get-state >/dev/null 2>&1; then
    android/test.sh "$OUT/Yoga2-$VERSION-android.apk"
    cp test-results/android/self-test.json "$OUT/android-self-test.json"
  else echo "No phone or emulator connected: Android checks not run."; fi
fi
# Windows is built and checked on GitHub's Windows machines when the tag is
# pushed (.github/workflows/windows.yml), which adds its zip and MSIX to the release.

step "Ready in $OUT"
ls -lh "$OUT" | sed 1d
[ -n "$PUBLISH" ] || { echo; echo "Dry run: nothing published. Add --publish to tag, push and create the GitHub Release."; exit 0; }

step "8. Publish v$VERSION"
git add package.json package-lock.json index.html version.json src docs/voice-ai-results.md 2>/dev/null || true
git commit -qm "v$VERSION" || true
git tag -a "v$VERSION" -m "v$VERSION"
git push -q origin main "v$VERSION"
awk "/^## v$VERSION/{f=1;next} /^## v/{f=0} f" CHANGELOG.md > "$OUT/notes.md"
gh release create "v$VERSION" --title "Yoga2 v$VERSION" --notes-file "$OUT/notes.md" $(ls "$OUT"/*.zip "$OUT"/*.apk "$OUT"/*.aab 2>/dev/null)
echo "Released: $(gh release view "v$VERSION" --json url -q .url)"
