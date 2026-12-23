# #1781: the phone's media volume while a phone test runs, and put back after however the test ends. Sourced by
# every shell script that tests on the phone (scripts/android-phone-parts.mjs does the same for the node scripts).
# The volume before the test is kept on the phone (/data/local/tmp/yoga2-volume-was) until it is put back: a test killed
# so hard that it could not put it back (kill -9, the Mac asleep, the cable out) leaves it there, and the next test puts
# back that one, not the test volume it finds.
#   . scripts/android-volume.sh; quiet_volume $TEST_PERCENT     sets that % of the maximum; NOW and MAX are set
# TEST_PERCENT is for a test that must be heard: by day SOUND_VOLUME (15 when not given), at night 0 (docs/RULES.md 9;
# scripts/silent-page.mjs says when). Run from the repository's folder. Every other test takes 0.
if node scripts/silent-page.mjs 2>/dev/null; then TEST_PERCENT=${SOUND_VOLUME:-15}; else TEST_PERCENT=0; fi
YOGA2_VOLUME_MARK=/data/local/tmp/yoga2-volume-was
# Both ways (as setVolumeCommand in android-phone-parts.mjs): ColorOS ignores media_session's --set while saying it set it.
yoga2_set_volume() { echo "cmd media_session volume --stream 3 --set $1 >/dev/null 2>&1; cmd audio set-volume 3 $1 >/dev/null 2>&1; true"; }
put_volume_back() {
  [ -n "$NOW" ] && "$ADB" shell "$(yoga2_set_volume $NOW) && rm -f $YOGA2_VOLUME_MARK" >/dev/null 2>&1
  NOW=
}
quiet_volume() {
  VOL=$("$ADB" shell cmd media_session volume --stream 3 --get 2>/dev/null | tr -d '\r' | sed -n 's/.*volume is \([0-9]*\) in range \[\([0-9]*\)\.\.\([0-9]*\)\].*/\1 \3/p')
  NOW=${VOL% *}; MAX=${VOL#* }; [ -n "$MAX" ] || MAX=15
  LEFT=$("$ADB" shell cat $YOGA2_VOLUME_MARK 2>/dev/null | tr -d '\r')
  case "$LEFT" in ''|*[!0-9]*) LEFT= ;; esac
  if [ -n "$LEFT" ]; then echo "Media volume: a test before did not put it back; putting back $LEFT, not $NOW"; NOW=$LEFT
  elif [ -n "$NOW" ]; then "$ADB" shell "echo $NOW > $YOGA2_VOLUME_MARK" >/dev/null 2>&1 || true; fi
  trap put_volume_back EXIT; trap 'exit 130' INT; trap 'exit 143' TERM; trap 'exit 129' HUP
  "$ADB" shell "$(yoga2_set_volume $(( MAX * $1 / 100 )))" >/dev/null 2>&1 || true
  echo "Media volume $NOW of $MAX before; $1 % for the run, put back after"
}
