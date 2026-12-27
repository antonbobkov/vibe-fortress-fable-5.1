#!/bin/bash
# Merge one finished agent branch into the local master, without committing.
#
# usage: AT="<note>" bash scripts/orchestrator/mrg.sh <branch> <head sha> "<close ids>" "<src link or empty>" [slug:n ...]
#   <close ids>  task ids the branch closes, e.g. "T-1181 T-1182" (run through scripts/close-task.mjs)
#   <src link>   backlog "source" cell for new rows, e.g. "[src](archive/tasks/T-1182-....md)"; empty = add no rows
#   slug:n       number each docs/work/T-NEW-<slug>.md as T-<n>
#   AT           text appended to the message's Gates line as "At this merge: <AT>",
#                e.g. "on top of master 5f3057c4; render, ui and golden tests on the combined tree."
#
# Fetches origin/<branch>, merges --no-ff --no-commit, numbers T-NEW files, closes tasks, adds backlog rows,
# runs docs:check, stages docs/reports/test/src/scripts and writes the merge message to
# <notes>/tmp/m-<branch>.txt (<notes> = $ORCH_NOTES, default ../<repo folder name>-notes). It does NOT commit: run the local checks, then
#   git commit -q -F ../vibe-fortress-fable-5.1-notes/tmp/m-<branch>.txt
# CAUTION: it stages everything, including files still holding conflict markers. After a conflict, resolve
# each file (take a side with `git checkout origin/<branch> -- <file>`, not --theirs) and grep for markers.
ROOT=$(git rev-parse --show-toplevel) || exit 1
cd "$ROOT" || exit 1
HERE="$ROOT/scripts/orchestrator"
NOTES="${ORCH_NOTES:-$ROOT/../$(basename "$ROOT")-notes}"
mkdir -p "$NOTES/tmp"
br=$1; head=$2; ids=$3; src=$4; shift 4
git fetch -q origin "$br" && git merge --no-ff --no-commit "origin/$br" 2>&1 | grep -i "conflict\|went well"
git status --short | grep -v '^[MADR] '
# A conflict is resolved by hand: the steps below stage whole folders and would hide it.
left=$(git diff --name-only --diff-filter=U)
[ -n "$left" ] && { echo "STOPPED at conflicts; resolve and stage them, then number, close and check by hand:"; echo "$left"; exit 1; }
nums=""; sedx=""
for p in "$@"; do
  slug=${p%:*}; n=${p#*:}
  f=$(ls "docs/work/T-NEW-$slug.md" "docs/archive/tasks/T-NEW-$slug.md" 2>/dev/null | head -1)
  [ -z "$f" ] && { echo "no T-NEW-$slug file"; continue; }
  d=$(dirname "$f")
  git mv "$f" "$d/T-$n-$slug.md"
  sed -i "1s/^# T-NEW —/# T-$n —/" "$d/T-$n-$slug.md"
  grep -rl "T-NEW-$slug" docs reports | xargs -r sed -i "s/T-NEW-$slug/T-$n-$slug/g"
  python3 "$HERE/fixnums.py" "$d/T-$n-$slug.md" | tail -1
  case $d in docs/work) nums="$nums T-$n";; esac
  sedx="$sedx; s/^New rows: T-NEW \(.*T-$n-$slug\)/New rows: T-$n \1/"
done
for t in $ids; do node scripts/close-task.mjs "$t" "$head" | tail -1; done
# No source given: point the new rows at the first task this merge closes.
if [ -n "$nums" ] && [ -z "$src" ] && [ -n "$ids" ]; then
  a=$(ls docs/archive/tasks/${ids%% *}-*.md 2>/dev/null | head -1)
  [ -n "$a" ] && src="[src](archive/tasks/$(basename "$a"))"
fi
[ -n "$nums" ] && { [ -n "$src" ] || echo "WARNING: no source, rows not added for$nums"; }
[ -n "$nums" ] && [ -n "$src" ] && python3 "$HERE/addrows.py" "$src" $nums | tail -1
npm run -s docs:check | tail -1
git add -A docs reports test src scripts
# Leave out new files the branch does not carry: other sessions (the owner's
# own) may be writing in this checkout (2026-12-22, design pages swept in).
for f in $(git diff --cached --name-only --diff-filter=A -- reports test src scripts); do
  git cat-file -e "origin/$br:$f" 2>/dev/null || { git rm -q --cached "$f"; echo "left out (not the branch's): $f"; }
done
msg=$(git log -1 --format=%B "origin/$br" | sed '1s/^/Merge /')
for p in "$@"; do slug=${p%:*}; n=${p#*:}; msg=$(echo "$msg" | sed "s/T-NEW-$slug/T-$n-$slug/g"); done
out="$NOTES/tmp/m-$br.txt"
if [ -n "$sedx" ]; then echo "$msg" | sed "${sedx#; }"; else echo "$msg"; fi > "$out"
[ -n "$AT" ] && sed -i "s|^\(Gates: .*\)$|\1. At this merge: $AT|" "$out"
echo "message: $out ($(grep -c 'T-NEW' "$out") T-NEW left)"
