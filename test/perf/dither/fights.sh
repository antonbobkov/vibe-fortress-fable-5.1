#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,mend=<c> PART=0 OF=7 SEEDS=12 TICKS=3000 SAVES=a,b
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  mkdir -p "$ROOT/../arm-$n/test/perf/dither"; cp test/perf/dither/${PROBE:-fights}.ts "$ROOT/../arm-$n/test/perf/dither/"
  (cd "$ROOT/../arm-$n" && npx esbuild test/perf/dither/${PROBE:-fights}.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
done
i=0; list=()
for s in ${SAVES//,/ }; do f=$(ls test/perf/dither/saves/$s*.deepholm | head -1); for m in $(tr , " " <<< "${MODES:-plain,hearth}"); do for ((k = ${FROM:-0}; k < ${SEEDS:-12}; k++)); do if ((i % ${OF:-1} == ${PART:-0})); then for n in "${names[@]}"; do list+=("$ROOT/../$n.mjs $f $m ${TICKS:-3000} $OUT/${PROBE:-fights}.jsonl $n $k"); done; fi; i=$((i + 1)); done; done; done
printf '%s\n' "${list[@]}" | xargs -P 4 -L 1 node --max-old-space-size=3500; s=$?; wc -l "$OUT/${PROBE:-fights}.jsonl"; [ "$(wc -l < "$OUT/${PROBE:-fights}.jsonl")" = "${#list[@]}" ] && exit $s; exit 1
