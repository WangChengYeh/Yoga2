#!/bin/zsh
# scripts/merge-release.sh <branch> <version>: a change's pull request to a web release, in one merge (#1666).
# The new version goes on the change's own branch (scripts/release.sh --bump --on), its checks run, it is squash-merged — code
# and version reach main, and GitHub Pages, together — then the Release is published (scripts/release.sh --publish --web).
# Before, the code merged first and the version two minutes later: Pages served the new code under the old ?v= meanwhile.
# Stopped after the merge (unit tests, network): the same command again finds main at that version and goes on to publish.
# Run it in a checkout of main that nothing else is using (it switches branches). Prints REL_LIVE <version> or REL_FAIL <why>.
B=$1; V=$2; LOG=${MERGE_LOG:-release/merge-$V.log}
[ -n "$B" ] && [ -n "$V" ] || { echo "usage: scripts/merge-release.sh <branch> <version>"; exit 2; }
cd "$(dirname "$0")/.." && mkdir -p "$(dirname "$LOG")"
# The merge waits for one check: CI's build (.github/workflows/pages.yml), on the very commit that was pushed. Only its success
# goes on. No check yet, GitHub not answering and a check still running are asked again, for 20 minutes; all else stops here.
wait_checks() {
  for i in $(seq 1 60); do
    sleep 20
    said=$(gh api "repos/{owner}/{repo}/commits/$1/check-runs?check_name=build" --jq '[.check_runs[] | .conclusion // .status] | unique | join(" ")' 2>&1)
    case "$said" in success) return 0 ;; failure|cancelled|timed_out|action_required|neutral|skipped|stale|startup_failure) break ;; esac
  done
  echo "REL_FAIL checks $1: ${said:-no build check}"; exit 1
}
# Something not committed here, or a merge left open (a run killed outright leaves its half-made version change): switching branches
# would carry it along. Whose it is this script cannot know, so it changes nothing and says how to clean it.
UNKNOWN=$(git status --porcelain -- src tests scripts | grep '^??'); CLEAN=
if git rev-parse -q --verify MERGE_HEAD > /dev/null; then CLEAN="git merge --abort"
elif [ -n "$UNKNOWN" ]; then CLEAN="git stash -u"
elif [ -n "$(git status --porcelain --untracked-files=no)" ]; then CLEAN="git stash"; fi
if [ -n "$CLEAN" ]; then
  git status --short | head -8
  echo "REL_FAIL not committed: the files above; nothing was changed. If they are yours, commit them. Else clean it with: $CLEAN"; exit 1
fi
git checkout -q main && git pull -q --ff-only || { echo "REL_FAIL pull"; exit 1; }
# Is this change merged already? main is at $V, and its branch is gone from GitHub (or, not deleted, holds nothing main has not).
git ls-remote --exit-code origin "refs/heads/$B" > /dev/null 2>&1; BRANCH=$?   # 0: there, 2: not there, else: GitHub did not answer
case $BRANCH in 0|2) ;; *) echo "REL_FAIL GitHub does not answer"; exit 1 ;; esac
MERGED=
if git show HEAD:package.json | grep -q "\"version\": *\"$V\""; then
  if [ $BRANCH = 2 ]; then MERGED=1
  elif git fetch -q origin "$B" && git diff --quiet main FETCH_HEAD; then MERGED=1
  else echo "REL_FAIL version: main is at $V already and $B is still on GitHub: delete the branch if it is merged, else a new version"; exit 1; fi
elif [ $BRANCH = 2 ]; then echo "REL_FAIL branch: no $B on GitHub, and main is not at $V"; exit 1; fi
if [ -n "$MERGED" ]; then echo "$B is merged as $V already: going on to publish" | tee $LOG
else
  { scripts/release.sh $V --bump --on $B; } > $LOG 2>&1 || { echo "REL_FAIL bump"; tail -5 $LOG; git checkout -q main; exit 1; }
  SHA=$(git rev-parse "origin/$B")   # what the bump pushed: this is checked, and only this is merged
  git checkout -q main
  wait_checks "$SHA"
  gh pr merge "$B" --squash --delete-branch --match-head-commit "$SHA" >> $LOG 2>&1 || { echo "REL_FAIL merge $B"; exit 1; }
  git pull -q --ff-only --tags
fi
# Out already, too (it stopped while waiting for the page): only the page is looked at.
if [ -z "$MERGED" ] || ! gh release view "v$V" > /dev/null 2>&1; then
  { scripts/release.sh $V --publish --web; } >> $LOG 2>&1 || { echo "REL_FAIL publish"; tail -8 $LOG; exit 1; }
fi
for i in $(seq 1 40); do curl -s "https://wangchengyeh.github.io/Yoga2/version.json?x=$RANDOM" | grep -q "\"$V\"" && { echo "REL_LIVE $V" | tee -a $LOG; exit 0; }; sleep 15; done
echo "REL_FAIL not live in 10 min"; exit 1
