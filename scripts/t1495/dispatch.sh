#!/bin/bash
# dispatch.sh <gh workflow run args...>: waits until fewer than two multi-job measure.yml runs (more than 3 measuring jobs) are open, then dispatches one.
open_multi() {
  local n=0 k ids
  ids=$(gh run list -w measure.yml -L 60 --json databaseId,status -q '.[]|select(.status!="completed")|.databaseId') || return 1
  for id in $ids; do
    k=$(gh api "repos/{owner}/{repo}/actions/runs/$id/jobs?per_page=100" -q '[.jobs[]|select(.conclusion!="skipped")]|length') || return 1
    [ "$k" -gt 3 ] && n=$((n+1))
  done
  echo $n
}
while :; do n=$(open_multi) && [ "$n" -lt 2 ] && break; sleep 600; done
echo "$(date) open multi-job runs before: $n"
gh workflow run measure.yml "$@" && sleep 8 && gh run list -w measure.yml -L 3 --json databaseId,headBranch,createdAt
