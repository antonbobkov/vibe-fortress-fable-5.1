#!/usr/bin/env bash
# NOT FOR MASTER: OLD_MODE=check|time ARMS=now=<commit>,old=<commit> PART=0 OF=6 TICKS=6000 [PASSES=2] [ONLY=<regex>]
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n"); T="$ROOT/../arm-$n"
  git fetch -q --depth 1 origin "$c" && git worktree add -q --detach "$T" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$T/node_modules"
  mkdir -p "$T/test/perf/oldsaves"; cp test/perf/oldsaves/old.ts "$T/test/perf/oldsaves/"
  sed -i 's/^const nullCanvasFactory/export const nullCanvasFactory/' "$T/src/app/screenshot.ts"
  (cd "$T" && npx esbuild test/perf/oldsaves/old.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error --define:import.meta.glob=__glob --banner:js='globalThis.__glob=()=>({});') || exit 1
done
i=0; list=()
for s in $(ls test/perf/oldsaves/saves/*.deepholm | grep -E "${ONLY:-.}"); do if ((i % ${OF:-1} == ${PART:-0})); then
  for ((p = 0; p < ${PASSES:-1}; p++)); do for n in "${names[@]}"; do list+=("$ROOT/../$n.mjs $OLD_MODE $s ${TICKS:-6000} $OUT/$OLD_MODE.jsonl $n"); done; done; fi; i=$((i + 1)); done
printf '%s\n' "${list[@]}" | xargs -P "${AT_ONCE:-1}" -L 1 node --max-old-space-size=4000; s=$?; wc -l "$OUT/$OLD_MODE.jsonl"; exit $s
