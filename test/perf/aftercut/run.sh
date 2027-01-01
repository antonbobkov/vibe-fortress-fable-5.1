#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<commit>,now=<commit> PART=0 OF=4 TICKS=12000
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n"); T="$ROOT/../arm-$n"
  git fetch -q --depth 1 origin "$c" && git worktree add -q --detach "$T" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$T/node_modules"
  mkdir -p "$T/test/perf/aftercut"; cp test/perf/aftercut/after.ts "$T/test/perf/aftercut/"
  (cd "$T" && npx esbuild test/perf/aftercut/after.ts --bundle --platform=node --format=esm --outfile="$ROOT/../after-$n.mjs" --log-level=error) || exit 1
done
i=0; for s in $(ls test/perf/aftercut/saves/*.deepholm | grep -E "${ONLY:-.}"); do if ((i % ${OF:-1} == ${PART:-0})); then for n in "${names[@]}"; do echo "$ROOT/../after-$n.mjs $s ${TICKS:-12000} $OUT/after.jsonl $n"; done; fi; i=$((i + 1)); done | xargs -P "${AT_ONCE:-2}" -L 1 node --max-old-space-size=3000; s=$?; wc -l "$OUT/after.jsonl"; exit $s
