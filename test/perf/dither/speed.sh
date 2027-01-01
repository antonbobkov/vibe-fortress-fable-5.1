#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,mend=<c> SAVES=a,b TICKS=1000 PASSES=4: each save played for so many ticks by each arm in turn, PASSES times; ms a tick (all, and systems 10 and 11), the quickest pass of each tick.
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  mkdir -p "$ROOT/../arm-$n/test/perf/dither"; cp test/perf/dither/speed.ts "$ROOT/../arm-$n/test/perf/dither/"
  (cd "$ROOT/../arm-$n" && npx esbuild test/perf/dither/speed.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
done
for s in ${SAVES//,/ }; do f=$(ls test/perf/dither/saves/$s*.deepholm | head -1); for m in plain hearth; do for ((p = 0; p < ${PASSES:-4}; p++)); do for n in "${names[@]}"; do node --max-old-space-size=3500 "$ROOT/../$n.mjs" "$f" "$m" "${TICKS:-1000}" "$OUT/speed.jsonl" "$n" "$p" || exit 1; done; done; done; done
