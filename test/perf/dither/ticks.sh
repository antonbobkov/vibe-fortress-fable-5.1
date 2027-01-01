#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,final=<c> ROUNDS=3: the repo's own tick probes (the reference fortress at 4x, T-1153; a Year-6 siege, T-1348), each arm in turn on one runner.
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
done
for ((r = 0; r < ${ROUNDS:-3}; r++)); do for n in "${names[@]}"; do for f in reference_ticks t1348_siege_ticks; do
  (cd "$ROOT/../arm-$n" && npx vitest run -c vitest.perf.config.ts "test/perf/$f.test.ts") > "$OUT/$f-$n-$r.log" 2>&1; echo "$f $n $r: $?"
done; done; done
