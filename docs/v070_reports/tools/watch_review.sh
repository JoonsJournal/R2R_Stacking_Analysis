#!/bin/bash
# REVIEW_S1_4: how the review folder is watched — by NAME and CONTENT, never by modification time.
#   watch_review.sh check            → print every file of docs/v070_review not in review_seen.txt, or whose content changed
#   watch_review.sh seen <file>…     → record those files (name + sha1 of the content) as read
#   watch_review.sh wait [minutes]   → check every 5 min (default up to 180 min); exit with the list as soon as there is one
DIR=/Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_review
SEEN=/Users/dongjoonlee/r2r_v070/review_seen.txt
touch "$SEEN"
check() {
  (cd "$DIR" && for f in *; do
    [ -f "$f" ] || continue
    h=$(shasum "$f" | cut -c1-12)
    if ! grep -qxF "$f $h" "$SEEN"; then
      if grep -q "^$f " "$SEEN"; then echo "CHANGED $f"; else echo "NEW $f"; fi
    fi
  done)
}
case "$1" in
  check) check ;;
  seen) shift; for f in "$@"; do b=$(basename "$f"); h=$(shasum "$DIR/$b" | cut -c1-12); grep -v "^$b " "$SEEN" > "$SEEN.tmp"; echo "$b $h" >> "$SEEN.tmp"; mv "$SEEN.tmp" "$SEEN"; done ;;
  wait) m=${2:-180}; for i in $(seq 0 5 "$m"); do out=$(check); if [ -n "$out" ]; then echo "$out"; exit 0; fi; sleep 300; done; echo "TIMEOUT ${m}min — nothing new" ;;
  fg)
    # REVIEW_S4_12b · S4-26: a wait run in the FOREGROUND (the turn is not ended), at most 9 min a call (under the tool's
    # 10 min limit) — called again and again by the implementer, up to 3 h. Every minute (and at once) it stamps
    # docs/v070_reports/.waiting (one line: time · what is waited for) so the reviewer can see it is alive (stale > 3 min = stopped).
    # Exits 0 with the list as soon as there is one (and removes .waiting); exits 3 when the 9 min pass with nothing.
    what=${2:-review}; W=/Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_reports/.waiting
    t0=$(date +%s); last=0
    while [ $(( $(date +%s) - t0 )) -lt 540 ]; do
      now=$(date +%s)
      if [ $(( now - last )) -ge 60 ]; then echo "$(date '+%Y-%m-%d %H:%M:%S') · 기다림: $what" > "$W"; last=$now; fi
      out=$(check); if [ -n "$out" ]; then rm -f "$W"; echo "$out"; exit 0; fi
      sleep 20
    done
    echo "NOTHING in 9 min"; exit 3 ;;
  stop) rm -f /Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_reports/.waiting ;;
  # RULE_멈춤_막기 M-4 · M-2: a long command's mark (.working — "time · what · about when it is done") and the mark left
  # before a turn is ended (.stopped — "time · why · the line to start again"); both not committed.
  working) echo "$(date '+%Y-%m-%d %H:%M:%S') · ${2:-work} · 어림 ${3:-?}" > /Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_reports/.working ;;
  worked) rm -f /Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_reports/.working ;;
  stopped) echo "$(date '+%Y-%m-%d %H:%M:%S') · ${2:-?} · 다시 시작: ${3:-?}" > /Users/dongjoonlee/Developer/R2R_Stacking_Analysis/docs/v070_reports/.stopped ;;
  *) echo "usage: $0 check | seen <file>… | wait [minutes] | fg [what] | stop | working <what> <HH:MM> | worked | stopped <why> <line>"; exit 2 ;;
esac
