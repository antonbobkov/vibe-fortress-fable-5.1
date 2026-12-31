#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,mend=<c> PART=0 OF=8 MODES=plain,hearth,keep TICKS=3600
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  mkdir -p "$ROOT/../arm-$n/test/perf/dither"; cp test/perf/dither/probe.ts "$ROOT/../arm-$n/test/perf/dither/"
  (cd "$ROOT/../arm-$n" && npx esbuild test/perf/dither/probe.ts --bundle --sourcemap --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
done
i=0; list=()
for s in test/perf/dither/saves/${ONLY:-}*.deepholm; do if ((i % ${OF:-1} == ${PART:-0})); then for m in ${MODES//,/ }; do for n in "${names[@]}"; do list+=("$ROOT/../$n.mjs $s $m ${TICKS:-3600} $OUT/dither.jsonl $n"); done; done; fi; i=$((i + 1)); done
printf '%s\n' "${list[@]}" | xargs -P 4 -L 1 node --max-old-space-size=3500; s=$?; wc -l "$OUT/dither.jsonl"; [ "$(wc -l < "$OUT/dither.jsonl")" = "${#list[@]}" ] && exit $s; exit 1
