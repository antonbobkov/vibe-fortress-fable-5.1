#!/bin/bash
# The gate: push the local master's HEAD only after the static checks pass locally and ci.yml (npm test + e2e)
# passes on GitHub on a throwaway gate/<sha> branch.
#
# usage: bash scripts/orchestrator/gate-gh.sh 2>&1 | tail -3        (run it in the background; it waits for CI)
#   Prints "pushed" and the head commit on success, "GATE FAILED; not pushed" otherwise.
# Optional: merge plain branches first, one spec per argument: "<branch> <T-id> <commits> <title>";
#   env UNBLOCK="T-x T-y" opens backlog rows whose needs are met. Normally run with no arguments after
#   committing a merge made with mrg.sh.
# Never commit on master while it runs.
ROOT=$(git rev-parse --show-toplevel) || exit 1
cd "$ROOT" || exit 1
NOTES="${ORCH_NOTES:-$ROOT/../$(basename "$ROOT")-notes}"
mkdir -p "$NOTES/tmp"
LOG="$NOTES/tmp/gate-gh.log"
for spec in "$@"; do
  read -r BR ID CM TITLE <<<"$spec"
  git merge --no-ff --no-commit "$BR" 2>&1 | tail -1
  U=$(git diff --name-only --diff-filter=U); [ -n "$U" ] && { echo "CONFLICT in $ID: $U"; exit 1; }
  ls docs/work/T-NEW-*.md 2>/dev/null && { echo "UNNUMBERED T-NEW in $ID"; exit 1; }
  node scripts/close-task.mjs "$ID" "$CM"
  git add -A docs reports ':!reports/screenshots' 2>/dev/null
  printf 'Merge %s: %s\n\nCloses: %s\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n' "$ID" "$TITLE" "$ID" | git commit -q -F -
  echo "merged $ID"
done
for id in $UNBLOCK; do
  python - "$id" <<'E'
import io,re,sys
p='docs/backlog.md';s=io.open(p,encoding='utf-8').read()
s=re.sub(r'(\| %s \|.*\| )[^|]*\| blocked \([^)]*\) \|'%sys.argv[1], r'\1— | open |', s)
io.open(p,'w',encoding='utf-8',newline='\n').write(s)
E
  sed -i 's/\*\*Needs:\*\* [^·]*·/**Needs:** — ·/' docs/work/$id-*.md
done
if [ -n "$UNBLOCK" ]; then git add docs; printf 'Unblock %s\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n' "$UNBLOCK" | git commit -q -F -; fi
[ "$(git grep -l '^<<<<<<< ' | wc -l)" = 0 ] || { echo "CONFLICT MARKERS"; exit 1; }
for c in typecheck lint content:check strings:check interface:check docs:check; do
  npm run -s $c > "$LOG.$c" 2>&1 && echo "$c ok" || { echo "$c FAILED"; tail -5 "$LOG.$c"; echo "GATE FAILED; not pushed"; exit 1; }
done
SHA=$(git rev-parse HEAD); GB="gate/$(git rev-parse --short HEAD)"
git push -q -f origin "HEAD:refs/heads/$GB" 2>/dev/null || { echo "push of $GB failed"; exit 1; }
OLDIDS=$(gh run list --workflow ci.yml --branch "$GB" -L 20 --json databaseId -q '.[].databaseId' 2>/dev/null | paste -sd'|')
for i in 1 2 3 4 5; do gh workflow run ci.yml --ref "$GB" >/dev/null 2>&1 && break; sleep 10; done
ID=""; for i in $(seq 1 90); do
  ID=$(gh run list --workflow ci.yml --branch "$GB" -L 5 --json databaseId,headSha -q ".[] | select(.headSha==\"$SHA\") | .databaseId" | grep -vxE "${OLDIDS:-none}" | head -1)
  [ -n "$ID" ] && break; sleep 10; done
[ -z "$ID" ] && { echo "CI run did not start; not pushed"; exit 1; }
echo "ci run $ID on $GB"
until [ "$(gh run view "$ID" --json status -q .status 2>/dev/null)" = completed ]; do sleep 60; done
C=$(gh run view "$ID" --json conclusion -q .conclusion); echo "ci conclusion: $C"
gh run view "$ID" --json jobs -q '.jobs[] | .name+" "+.conclusion'
if [ "$C" = success ]; then
  git push -q origin HEAD:master && echo pushed && git push -q origin --delete "$GB"
else
  gh run view "$ID" --log-failed 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | grep -E "FAIL|Error|✗|failed" | head -15
  echo "GATE FAILED; not pushed"
fi
git log --oneline -1
