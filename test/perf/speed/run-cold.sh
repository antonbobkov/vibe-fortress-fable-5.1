#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,mend=<c> SAVES FIRST=101 PASSES: profiles of the one tick, each in a process of its own.
set -euo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  mkdir -p "$ROOT/../arm-$n/test/perf/speed"; cp test/perf/speed/*.ts "$ROOT/../arm-$n/test/perf/speed/"
  (cd "$ROOT/../arm-$n" && npx esbuild test/perf/speed/prof.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error)
done
for ((p = 0; p < ${PASSES:-8}; p++)); do for s in ${SAVES//,/ }; do for n in "${names[@]}"; do COLD=1 SIDE=$n node "$ROOT/../$n.mjs" "test/perf/speed/saves/$s.deepholm" 1 "${FIRST:-101}" 1 "$OUT"; done; done; done
python3 test/perf/speed/cold.py "$OUT/cold.jsonl" | tee "$OUT/cold.txt"
