#!/usr/bin/env bash
# Starts the day's video stream on the live site (api/daily.js), one piece of work per call: the pick, then one
# write-up at a time. Needs no key. Used by the daily cloud run (docs/daily-routine.md §8), which is on time; GitHub's
# hourly job fills in what is left. Refused calls may count against Gemini's free quota, so it stops early when busy.
# Ends within 10 minutes with one last line: DONE, MORE (run it again), BUSY, NO QUOTA or UNREACHABLE.
set -u
URL="${SIGNAL_URL:-https://signal.wuqihang.com}/api/daily?step=1"
LIMIT="${LIMIT:-200}"; WAIT="${WAIT:-90}"
start=$SECONDS; refused=0; failed=0
while [ $((SECONDS - start)) -lt "$LIMIT" ]; do
  out=$(curl -s -m 290 "$URL" | tr -s ' ')
  echo "${out:-no answer}" | cut -c1-400
  case "$out" in
    *'"spent":true'*) echo "NO QUOTA"; exit 0 ;;
    *'"busy":true'*|*'"error"'*) refused=$((refused + 1)); [ "$refused" -ge 2 ] && { echo "BUSY"; exit 0; }; sleep "$WAIT" ;;
    *'"left":0'*) echo "DONE"; exit 0 ;;
    *'"left"'*) ;;
    *) failed=$((failed + 1)); [ "$failed" -ge 2 ] && { echo "UNREACHABLE"; exit 0; }; sleep 5 ;;
  esac
done
echo "MORE"
