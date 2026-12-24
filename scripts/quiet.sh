#!/bin/sh
# Does an app's self-test make sound? Prints --mute (the app then turns its own sound off) or nothing.
#   $(sh scripts/quiet.sh "$SOUND")      SOUND: 1 when --sound was asked for
# Without --sound: never. With it: only from 9 in the morning to midnight, Taiwan time (the person, 2026-12-25: no sound from tests from midnight to 9).
[ "$1" = 1 ] || { echo --mute; exit 0; }
H=${YOGA2_HOUR:-$(TZ=Asia/Taipei date +%H)}
[ "${H#0}" -ge 9 ] || { echo "It is before 9 in Taiwan: the test runs without sound, --sound or not." >&2; echo --mute; }
