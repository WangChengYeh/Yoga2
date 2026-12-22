#!/bin/zsh
# scripts/merge-release.sh <branch> <version>: a change's pull request to a web release, in one merge (#1666).
# The new version goes on the change's own branch (scripts/release.sh --bump --on), its checks run, it is squash-merged — code
# and version reach main, and GitHub Pages, together — then the Release is published (scripts/release.sh --publish --web).
# Before, the code merged first and the version two minutes later: Pages served the new code under the old ?v= meanwhile.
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
git checkout -q main && git pull -q --ff-only || { echo "REL_FAIL pull"; exit 1; }
{ scripts/release.sh $V --bump --on $B; } > $LOG 2>&1 || { echo "REL_FAIL bump"; tail -5 $LOG; git checkout -q main; exit 1; }
SHA=$(git rev-parse "origin/$B")   # what the bump pushed: this is checked, and only this is merged
git checkout -q main
wait_checks "$SHA"
gh pr merge "$B" --squash --delete-branch --match-head-commit "$SHA" >> $LOG 2>&1 || { echo "REL_FAIL merge $B"; exit 1; }
git pull -q --ff-only --tags
{ scripts/release.sh $V --publish --web; } >> $LOG 2>&1 || { echo "REL_FAIL publish"; tail -8 $LOG; exit 1; }
for i in $(seq 1 40); do curl -s "https://wangchengyeh.github.io/Yoga2/version.json?x=$RANDOM" | grep -q "\"$V\"" && { echo "REL_LIVE $V" | tee -a $LOG; exit 0; }; sleep 15; done
echo "REL_FAIL not live in 10 min"; exit 1
