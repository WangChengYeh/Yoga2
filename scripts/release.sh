#!/bin/sh
# Release flow. Every update of the web site goes through it, with a new version number
# (GitHub Pages publishes main; the version stamps every file so no stale code mixes in).
#
# --publish releases at once: after the unit tests and the web build it tags, pushes and
# creates the GitHub Release, then builds each app and uploads its files to that release
# as soon as they are ready; the slower checks (Mac self-test, Android on a phone, voice-AI
# test) run after the upload and their results are added to the release notes. Every app is
# built here, Windows too (windows/package.sh, .NET 8 SDK); GitHub builds nothing for a release.
# Without --publish: the same builds and checks, nothing public.
# The version change goes through a pull request like any other change; main is never
# pushed by this script:
#   scripts/release.sh 0.12.0 --bump           # branch release/v0.12.0 + PR with the new version
#   scripts/release.sh 0.12.0 --bump --on fix-x # the new version on the change's own branch fix-x (#1666: one PR, one merge:
#                                              # GitHub Pages never serves new code under the old ?v=); scripts/merge-release.sh
#   (Agent 1 merges that PR once CI passes: docs/RULES.md 「工作方式」 4)
#   scripts/release.sh 0.12.0                  # dry run
#   scripts/release.sh 0.12.0 --publish        # on the merged main: tag, release now, apps follow
# Options:
#   --android-files DIR  Android files already signed with the Google Play upload key
#                        (DIR/Yoga2-X.Y.Z-android.apk and .aab, e.g. android/build/out)
#   --keystore FILE      build Android now with the upload key (asks its password)
#   --team TEAMID        Xcode team for the iPhone test build (.ipa; installs only on that
#                        team's registered iPhones); without it no iPhone file
#   --skip-qa            skip the voice-AI model test (it reads .cache/models/, no download)
#   --web                web only: publish the site and the Release, build no app. Features
#                        are checked on the web first; the apps catch up later (docs/RULES.md 5) by
#                        running --publish again on the newest web release (it finds the
#                        Release already there and only adds the app files). They must come from
#                        that release's own commit: when main has moved on, it says what to do.
# Without either Android option the Android files carry the debug key and are not uploaded.
# No app carries an AI model: each downloads Gemma 4 E2B after install.
set -e
cd "$(dirname "$0")/.."
export JAVA_HOME=${YOGA2_JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}; export PATH="$JAVA_HOME/bin:$PATH"
VERSION=$1; shift || true
[ -n "$VERSION" ] || { echo "usage: scripts/release.sh X.Y.Z [--bump | --publish] [--web] [--android-files DIR | --keystore FILE] [--team TEAMID] [--skip-qa]"; exit 2; }
PUBLISH=; BUMP=; QA=1; KEYSTORE=; ANDROID_FILES=; TEAM=; WEB=; ON=
while [ $# -gt 0 ]; do case "$1" in
  --publish) PUBLISH=1 ;; --bump) BUMP=1 ;; --skip-qa) QA= ;; --web) WEB=1 ;;
  --on) ON=$2; shift ;; --keystore) KEYSTORE=$2; shift ;; --android-files) ANDROID_FILES=$2; shift ;; --team) TEAM=$2; shift ;;
esac; shift; done
OUT=release/v$VERSION; mkdir -p "$OUT"
TAG=v$VERSION; NOTES=$OUT/notes.md; FAILED=
step() { echo; echo "== $*"; }
# Uploads files to the release (publish) or just lists them (dry run).
upload() { if [ -n "$PUBLISH" ]; then gh release upload "$TAG" "$@" --clobber && echo "uploaded: $*"; else echo "ready: $*"; fi; }
# One check's result in the release notes. Published, the text on GitHub is read first and only this check's line in it changes
# (scripts/release-note.mjs): others add results there meanwhile (the Android phone's, docs/RULES.md 「工作方式」 15). GitHub not
# answering stops no build: the line is said at the end instead.
UNWRITTEN=
note() {
  if [ -z "$PUBLISH" ]; then node scripts/release-note.mjs "$NOTES" "$*"; return; fi
  if gh release view "$TAG" --json body -q .body > "$NOTES.new" && node scripts/release-note.mjs "$NOTES.new" "$*" \
    && gh release edit "$TAG" --notes-file "$NOTES.new" >/dev/null; then mv "$NOTES.new" "$NOTES"
  else echo "Not written in the release: $*"; UNWRITTEN="$UNWRITTEN
  - $*"; fi
}
signer() { keytool -J-Duser.language=en -printcert -jarfile "$1" 2>/dev/null | sed -n 's/^Owner: //p' | head -1; }

if [ -n "$BUMP" ]; then
  step "Version $VERSION as a pull request"
  # Every file git knows, not only the code: what stops half-way is undone below, and that puts them all back.
  [ -z "$(git status --porcelain)" ] || { git status --short; echo "Commit or stash first."; exit 1; }
  # With --on the section is on the change's branch: looked for there (the first --on release stopped here on main).
  [ -n "$ON" ] || grep -q "^## v$VERSION（20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]）" CHANGELOG.md || { echo "CHANGELOG.md has no '## v$VERSION（YYYY-MM-DD）' section (dated, CLAUDE.md)."; exit 1; }
  # From the first change until the version is committed, whatever stops the script (a step that fails, Ctrl-C, a closed terminal)
  # undoes it: the branch it began on, without the half-made version. Left in the tree, those files make main look as if it were
  # at the new version already. A release/ branch is dropped; a change's own branch (--on) is left as it was pushed.
  FROM=$(git symbolic-ref -q --short HEAD || git rev-parse HEAD)
  undo() { CODE=$?; set +e; trap - EXIT INT TERM HUP; git reset -q --hard; git checkout -q "$FROM"; [ -n "$ON" ] || git branch -qD "release/v$VERSION"; echo "The version change is undone: on $FROM again, nothing left of it."; exit $CODE; }
  undo_if_stopped() { trap undo EXIT; trap 'exit 130' INT; trap 'exit 143' TERM HUP; }
  if [ -n "$ON" ]; then
    # #1666: on the change's own branch. First its ?v= stamps as main's, so merging main conflicts only where both changed
    # the same code (every stamp differs between two versions), then main merged in, then the new version on top.
    # A list with && does not stop the script by itself: without the branch, all that follows would be done on main.
    { git fetch -q origin main "$ON" && git checkout -q -B "$ON" "origin/$ON"; } || { echo "Cannot get $ON from GitHub (is it there, or merged already?): nothing changed."; exit 1; }
    undo_if_stopped
    MAINV=$(git show origin/main:version.json | sed -n 's/.*"version": *"\([0-9.]*\)".*/\1/p')
    npm version "$MAINV" --no-git-tag-version --allow-same-version >/dev/null && node scripts/prepare-release.mjs >/dev/null
    git commit -qam "Stamps as main (v$MAINV)" || true
    # Lines changed next to a stamp still conflict: where one side changed only stamps, the other side wins (resolve-stamps.mjs).
    if ! git -c merge.conflictStyle=diff3 merge -q --no-edit origin/main; then
      CONFLICTED=$(git diff --name-only --diff-filter=U)
      if node scripts/resolve-stamps.mjs $CONFLICTED && git add $CONFLICTED && git commit -q --no-edit; then echo "Stamp-only conflicts resolved: $CONFLICTED"
      else git merge --abort; echo "$ON conflicts with main: merge main into it by hand first."; exit 1; fi
    fi
    grep -q "^## v$VERSION（20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]）" CHANGELOG.md || { echo "CHANGELOG.md on $ON has no '## v$VERSION（YYYY-MM-DD）' section (dated, CLAUDE.md)."; exit 1; }
  else
    { git fetch -q origin main && git checkout -q -B "release/v$VERSION" origin/main; } || { echo "Cannot start release/v$VERSION from GitHub's main: nothing changed."; exit 1; }
    undo_if_stopped
  fi
  npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null
  # #1609: the Xcode project's own version too, so a build from Xcode shows this version (ios/package.sh sets it on the command line).
  sed -i '' "s/MARKETING_VERSION = [0-9.]*;/MARKETING_VERSION = $VERSION;/" ios/Yoga2.xcodeproj/project.pbxproj
  node scripts/build-levels-index.mjs   # buildings merged since the last release go on the map now (issue 856)
  node scripts/prepare-release.mjs && node scripts/sync-pages.mjs
  # Every file the page fetches carries this version, or an update mixes new files with old ones (the person,
  # 2026-12-16: 「release check 要加」). Before the pull request: merging it already publishes the site. About a minute.
  step "File versions (v$VERSION)"
  node scripts/check-file-versions.mjs || { echo "A file without this version (above, with the code that asked for it): no version PR."; exit 1; }
  # No version waits for the full test (scripts/release-test.mjs): it runs behind, after the release, and what it finds is the next
  # version's (the person, 2027-01-01: 「测试跟开发是可以分离的」; docs/RULES.md 「工作方式」 5, 6 and 12).
  git add package.json package-lock.json version.json index.html src ios/Yoga2.xcodeproj/project.pbxproj
  git commit -qm "Version $VERSION"
  trap - EXIT INT TERM HUP
  if [ -n "$ON" ]; then git push -q origin "HEAD:$ON"; echo "Version $VERSION is on $ON: merging its pull request publishes code and version together."; exit 0; fi
  # This branch is the script's own: made afresh from main each time, so a run that stopped here (GitHub did not answer) is simply run again.
  stopped() { git checkout -q "$FROM"; echo "GitHub did not take $1 (above): this command again goes on from here."; exit 1; }
  git push -qu --force origin "release/v$VERSION" || stopped "the branch release/v$VERSION"
  [ "$(gh pr view "release/v$VERSION" --json state -q .state 2>/dev/null)" != OPEN ] || { echo "Its pull request is there already."; exit 0; }
  gh pr create --base main --title "Version $VERSION" --body "Sets the version to $VERSION (package.json, the ?v= stamps, version.json, index.html). After merge: \`scripts/release.sh $VERSION --publish\` on main." || stopped "the pull request"
  exit 0
fi

step "1. Clean tree on main"
# Everything, also a model or an iPhone file nobody has added yet: the apps take what lies in the folder (issue 2397). What the scripts make is in .gitignore.
[ -z "$(git status --porcelain)" ] || { git status --short; echo "Commit or stash first."; exit 1; }
HEAD=$(git rev-parse HEAD)
if [ -n "$PUBLISH" ]; then
  # Out already (the apps follow a web release, or a run that stopped goes on): the files must be built from the very commit the
  # tag on GitHub stands on. main has often moved on by then, still with the same version number.
  REFS=$(git ls-remote origin "refs/tags/$TAG" "refs/tags/$TAG^{}"); RELEASED=$(echo "$REFS" | tail -1 | cut -f1)
  if [ -n "$RELEASED" ] && [ "$RELEASED" != "$HEAD" ]; then
    echo "$TAG is out already, made from $(echo "$RELEASED" | cut -c1-9); this is $(echo "$HEAD" | cut -c1-9), other code. Do one of these:"
    echo "  its own apps:       git fetch origin tag $TAG && git checkout $TAG, this same command again, then git checkout main"
    echo "  the newer code too: a new version (scripts/merge-release.sh, or --bump), then this command with that version"; exit 1
  fi
  if [ -z "$RELEASED" ]; then
    [ "$(git branch --show-current)" = main ] || { echo "Publish from main."; exit 1; }
    git fetch -q origin main; [ "$HEAD" = "$(git rev-parse origin/main)" ] || { echo "main is not origin/main: git pull first."; exit 1; }
  fi
  [ "$(node -p "require('./package.json').version")" = "$VERSION" ] || { echo "main is not at $VERSION yet: scripts/release.sh $VERSION --bump, then merge that PR."; exit 1; }
fi
grep -q "^## v$VERSION（20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]）" CHANGELOG.md || { echo "CHANGELOG.md has no '## v$VERSION（YYYY-MM-DD）' section (dated, CLAUDE.md)."; exit 1; }
if [ -n "$ANDROID_FILES" ]; then
  for f in apk aab; do [ -f "$ANDROID_FILES/Yoga2-$VERSION-android.$f" ] || { echo "No $ANDROID_FILES/Yoga2-$VERSION-android.$f"; exit 1; }; done
  case "$(signer "$ANDROID_FILES/Yoga2-$VERSION-android.aab")" in *"Android Debug"*|"") echo "$ANDROID_FILES holds debug-signed Android files."; exit 1 ;; esac
  OF=$(cat "$ANDROID_FILES/Yoga2-$VERSION-android.commit" 2>/dev/null || true); [ "$OF" = "$(git rev-parse HEAD)" ] || { echo "The Android files are of commit ${OF:-(not written down)}, this release is $(git rev-parse HEAD): android/package.sh again, on it."; exit 1; }
fi

if [ -z "$PUBLISH" ]; then step "2. Version $VERSION (dry run, not committed)"; npm version "$VERSION" --no-git-tag-version --allow-same-version >/dev/null; fi

step "3. Unit tests"
# The gate is npm test's own exit status (#1779): "# fail 0" alone let a file through that was cancelled in the
# parallel run and failed again alone, and the pipeline's status was tee's. The summary for the notes comes after.
# A web release: GitHub ran the same tests on the pull request this commit came in with, so they are not run again here (the person,
# 2027-01-02: 「因為GitHub 會試，你就不要試」). No such answer, or a part that did not pass: they run here as before. Apps always run them.
TESTED=; if [ -n "$WEB" ] && [ -n "$PUBLISH" ]; then
  MERGED=$(gh api "repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/pulls" -q '.[0].number' 2>/dev/null || true)
  [ -z "$MERGED" ] || TESTED=$(gh pr view "$MERGED" --json statusCheckRollup -q '[.statusCheckRollup[]|select((.name//"")|startswith("units"))]|if length>0 and all(.conclusion=="SUCCESS") then "yes" else "" end' 2>/dev/null || true)
fi
if [ "$TESTED" = yes ]; then echo "GitHub passed the unit tests of pull request $MERGED: not run again here." | tee "$OUT/unit-tests.txt"; else
npm test > "$OUT/unit-tests.log" 2>&1 || { tail -40 "$OUT/unit-tests.log"; echo "Unit tests failed (whole log: $OUT/unit-tests.log): no release."; exit 1; }
grep -E "^# (tests|pass|fail)" "$OUT/unit-tests.log" | tee "$OUT/unit-tests.txt"; fi

step "4. Web build"
npm run build >/dev/null
node scripts/check-file-versions.mjs | tee "$OUT/file-versions.txt"; grep -q " — passed" "$OUT/file-versions.txt"   # before anything public

awk "/^## v$VERSION/{f=1;next} /^## v/{f=0} f" CHANGELOG.md > "$NOTES"
printf '\n### 檔案與檢查（陸續補上）\n- 單元測試：%s\n' "$(tr '\n' ' ' < "$OUT/unit-tests.txt")" >> "$NOTES"
if [ -n "$PUBLISH" ]; then
  step "5. Publish $TAG now (apps follow)"
  if gh release view "$TAG" >/dev/null 2>&1; then echo "$TAG is already released: adding the app files to it"
  else
    # The tag is there already when a run stopped after it (GitHub did not make the release): it is used as it is. On GitHub
    # (made from another computer, or this one's was taken off) it is on this very commit (step 1): that one is taken here too.
    AT=$(git rev-parse -q --verify "refs/tags/$TAG^{commit}" || true)
    if [ -n "$RELEASED" ]; then echo "$TAG is on GitHub already, on this commit: used as it is"; git fetch -q origin "+refs/tags/$TAG:refs/tags/$TAG"
    elif [ -z "$AT" ]; then git tag -a "$TAG" -m "$TAG"
    elif [ "$AT" != "$HEAD" ]; then echo "$TAG is a tag here on $(echo "$AT" | cut -c1-9), not this commit, and was never released: git tag -d $TAG, then this command again."; exit 1; fi
    [ -n "$RELEASED" ] || git push -q origin "$TAG" || { echo "GitHub did not take the tag $TAG (above): this command again goes on from here."; exit 1; }
    if [ -n "$WEB" ]; then printf '\n- App：這一版只更新網頁；App 之後用最新的網頁版跟上。\n' >> "$NOTES"; fi
    gh release create "$TAG" --title "Yoga 3D City $TAG" --notes-file "$NOTES"
  fi
  echo "Released: $(gh release view "$TAG" --json url -q .url)"
fi
if [ -n "$WEB" ]; then step "Done (web only): apps catch up later with: scripts/release.sh $VERSION --publish"; exit 0; fi

step "6. Mac app"
if mac/package.sh > "$OUT/mac-build.log" 2>&1; then tail -1 "$OUT/mac-build.log"
  MAC_ZIP=mac/build/Yoga2-$VERSION-mac.zip; cp "$MAC_ZIP" "$OUT/"; upload "$OUT/Yoga2-$VERSION-mac.zip"
  if [ "${YOGA2_APPLE_TESTS:-}" != 1 ]; then note "Mac App 自我測試：由 Agent 1 跑（RULES 15）"
  elif mac/test.sh --packed; then cp test-results/mac/self-test.json "$OUT/mac-self-test.json"; note "Mac App 自我測試：通過"
  else FAILED="$FAILED mac-test"; note "Mac App 自我測試：有失敗，檢查中"; fi
else FAILED="$FAILED mac-build"; note "Mac App 自我測試：建置失敗，稍後補上"; fi

step "6a. Windows app (built here)"
if windows/package.sh "$OUT/windows" > "$OUT/windows-build.log" 2>&1; then tail -2 "$OUT/windows-build.log"
  cp "$OUT/windows/v$VERSION/Yoga2-$VERSION-windows.zip" "$OUT/windows/v$VERSION/Yoga2-$VERSION-windows.msix" "$OUT/"
  upload "$OUT/Yoga2-$VERSION-windows.zip" "$OUT/Yoga2-$VERSION-windows.msix"
  note "Windows（x64）：在 Mac 上建置；自我測試要在 Windows 上跑"
else FAILED="$FAILED windows-build"; note "Windows（x64）：建置失敗，稍後補上"; fi

step "6b. iPhone test build"
if [ -n "$TEAM" ]; then
  if ios/package.sh --device --team "$TEAM" --no-install > "$OUT/ios-build.log" 2>&1; then
    cp "ios/build/Yoga2-$VERSION-iphone.ipa" "$OUT/"; upload "$OUT/Yoga2-$VERSION-iphone.ipa"
    note "iPhone 測試版（.ipa）：只能裝在已登記的 iPhone"
  else FAILED="$FAILED ios-build"; note "iPhone 測試版（.ipa）：建置失敗，稍後補上"; fi
else echo "No --team: no iPhone file."; fi

# #1649: the iPhone is tested like the other apps. The simulator always (ios/test.sh); a real iPhone too when one is connected
# and unlocked (ios/device-test.sh: it closes the app the person has open, and needs no hands). Both go in the release notes.
# The iPhone, the simulators and the Mac app are Agent 1's (docs/RULES.md 「工作方式」 15): their tests run there, not from this script, unless
# YOGA2_APPLE_TESTS=1 says the one running it is their user.
step "6c. iPhone self-test"
if [ "${YOGA2_APPLE_TESTS:-}" != 1 ]; then note "iPhone 自我測試（模擬器和實機）：由 Agent 1 跑（RULES 15）"; else
if ios/package.sh > "$OUT/ios-sim-build.log" 2>&1 && ios/test.sh > "$OUT/ios-sim-test.log" 2>&1; then
  cp test-results/ios/self-test.json "$OUT/ios-self-test.json" 2>/dev/null || true; note "iPhone 自我測試（模擬器）：通過"
else FAILED="$FAILED ios-test"; note "iPhone 自我測試（模擬器）：有失敗，檢查中（$(grep -m1 '^FAIL' "$OUT/ios-sim-test.log" | cut -c1-80)）"; fi
PHONE=$(xcrun devicectl list devices 2>/dev/null | grep physical | grep -E 'connected|available' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
if [ -z "$PHONE" ]; then note "iPhone 實機自我測試：沒有連著 iPhone，這次沒在 iPhone 上測"
elif xcrun devicectl device info lockState --device "$PHONE" 2>/dev/null | grep -q 'passcodeRequired: true'; then note "iPhone 實機自我測試：手機鎖著，這次沒在 iPhone 上測"
elif ios/device-test.sh --rounds 1 > "$OUT/ios-device-test.log" 2>&1; then cp test-results/ios-device/result.txt "$OUT/ios-device-result.txt"; note "iPhone 實機自我測試：通過（每一關走一輪）"
elif grep -q '^NOT FINISHED' "$OUT/ios-device-test.log" && ! grep -q '^FAIL' "$OUT/ios-device-test.log"; then note "iPhone 實機自我測試：沒跑完（測試中手機被拿去用或連不上），這次不算測過"
else FAILED="$FAILED ios-device-test"; note "iPhone 實機自我測試：有失敗，檢查中（$(grep -m1 '^FAIL' "$OUT/ios-device-test.log" | cut -c1-80)）"; fi
fi

step "7. Android"
ADB=${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb
if [ -n "$ANDROID_FILES" ]; then
  cp "$ANDROID_FILES/Yoga2-$VERSION-android.apk" "$ANDROID_FILES/Yoga2-$VERSION-android.aab" "$OUT/"
else
  # Only what this run builds: an earlier run's files, of other code, may still be here.
  rm -f "$OUT/Yoga2-$VERSION-android."*
  android/package.sh --out "$OUT" ${KEYSTORE:+--keystore "$KEYSTORE"} || { rm -f "$OUT/Yoga2-$VERSION-android."*; FAILED="$FAILED android-build"; note "Android 檔案：建置失敗，稍後補上"; }
fi
if [ -f "$OUT/Yoga2-$VERSION-android.aab" ]; then
  case "$(signer "$OUT/Yoga2-$VERSION-android.aab")" in
    *"Android Debug"*|"") echo "Android files carry the debug key: not uploaded (use --android-files or --keystore)."; note "Android 檔案：還沒上傳（要用上傳金鑰簽名）" ;;
    *) upload "$OUT/Yoga2-$VERSION-android.apk" "$OUT/Yoga2-$VERSION-android.aab"; note "Android 檔案：已上傳"
       # The Android phone is Agent 2's (docs/RULES.md 「工作方式」 15, #1780): its tests run there, not from this script,
       # unless YOGA2_ANDROID_PHONE_TEST=1 says the one running it is the phone's user.
       if [ "${YOGA2_ANDROID_PHONE_TEST:-}" = 1 ] && "$ADB" get-state >/dev/null 2>&1; then
         # The dev version of the same code: the uploaded one takes nothing from a test that starts it (#2084).
         if android/package.sh --dev --out "$OUT" && android/test.sh "$OUT/Yoga2-$VERSION-android-dev.apk"; then cp test-results/android/self-test.json "$OUT/android-self-test.json"; note "Android 手機自我測試：通過"
         else FAILED="$FAILED android-test"; note "Android 手機自我測試：有失敗，檢查中"; fi
         # A formal (X.Y.0) release: the phone's own microphone records every level's show, and its music must be
         # there second by second (scripts/sound-check.mjs; the person, 2026-12-14: 「要確保 show 都有完整聲音」).
         case "$VERSION" in *.*.0)
           if scripts/android-sound-check.sh; then cp test-results/sound/android/result.json "$OUT/android-sound-check.json"; note "Android 表演聲音：每支表演都完整（手機麥克風錄音比對）"
           elif C=$?; [ $C -eq 3 ]; then note "Android 表演聲音：沒跑（會出聲，只在 9:00–24:00 跑）"
           elif [ $C -eq 2 ]; then note "Android 表演聲音：麥克風沒錄到校正音（音量或環境），這次無效，要重跑"
           else FAILED="$FAILED android-sound"; note "Android 表演聲音：有表演缺聲，檢查中（test-results/sound/android）"; fi ;;
         esac
       else note "Android 手機自我測試：由 Agent 2 在手機上跑（RULES 15）"; fi ;;
  esac
fi

if [ -n "$QA" ]; then
  step "8. Voice AI test (real app, real models)"
  # Its own exit status (it was tail's), 1 when a model did not run; and only the summary this run wrote.
  rm -f "$OUT/voice-ai/SUMMARY.md"
  if node scripts/run-voice-ai-qa.mjs --models web,system --out "$OUT/voice-ai" > "$OUT/voice-ai.log" 2>&1; then
    tail -7 "$OUT/voice-ai.log"; echo "For docs/voice-ai-results.md, with the next pull request: $OUT/voice-ai/SUMMARY.md" # not copied here: main lay changed, and the next release stopped at it (issue 2666)
    note "語音 AI：$(grep -m1 '^| web' "$OUT/voice-ai/SUMMARY.md" | cut -d'|' -f3 | tr -d ' ') 句對"
  else tail -7 "$OUT/voice-ai.log"; FAILED="$FAILED voice-ai"; note "語音 AI：沒跑完，檢查中"; fi
fi

step "Done: $OUT"
ls -lh "$OUT" | sed 1d
[ -n "$PUBLISH" ] || echo "Dry run: nothing published. Add --publish to release now."
[ -z "$UNWRITTEN" ] || { echo "GitHub did not take these lines of the release text; put them in by hand:$UNWRITTEN"; FAILED="$FAILED release-notes"; }
[ -z "$FAILED" ] || { echo "Failed:$FAILED"; exit 1; }
