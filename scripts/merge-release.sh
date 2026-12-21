#!/bin/zsh
# scripts/merge-release.sh <branch> <version>: a change's pull request to a web release, in one merge (#1666).
# The new version goes on the change's own branch (scripts/release.sh --bump --on), its checks run, it is squash-merged — code
# and version reach main, and GitHub Pages, together — then the Release is published (scripts/release.sh --publish --web).
# Before, the code merged first and the version two minutes later: Pages served the new code under the old ?v= meanwhile.
# Run it in a checkout of main that nothing else is using (it switches branches). Prints REL_LIVE <version> or REL_FAIL <why>.
B=$1; V=$2; LOG=${MERGE_LOG:-release/merge-$V.log}
[ -n "$B" ] && [ -n "$V" ] || { echo "usage: scripts/merge-release.sh <branch> <version>"; exit 2; }
cd "$(dirname "$0")/.." && mkdir -p "$(dirname "$LOG")"
wait_checks() { sleep 30; for i in $(seq 1 60); do s=$(gh pr checks "$1" 2>&1); echo "$s" | grep -qE "pending|queued|in_progress" || break; sleep 20; done; echo "$s" | grep -q "fail" && { echo "REL_FAIL checks $1"; echo "$s"; exit 1; }; }
git checkout -q main && git pull -q --ff-only || { echo "REL_FAIL pull"; exit 1; }
{ scripts/release.sh $V --bump --on $B; } > $LOG 2>&1 || { echo "REL_FAIL bump"; tail -5 $LOG; git checkout -q main; exit 1; }
git checkout -q main
wait_checks "$B"
gh pr merge "$B" --squash --delete-branch >> $LOG 2>&1 || { echo "REL_FAIL merge $B"; exit 1; }
git pull -q --ff-only --tags
{ scripts/release.sh $V --publish --web; } >> $LOG 2>&1 || { echo "REL_FAIL publish"; tail -8 $LOG; exit 1; }
for i in $(seq 1 40); do curl -s "https://wangchengyeh.github.io/Yoga2/version.json?x=$RANDOM" | grep -q "\"$V\"" && { echo "REL_LIVE $V" | tee -a $LOG; exit 0; }; sleep 15; done
echo "REL_FAIL not live in 10 min"; exit 1
