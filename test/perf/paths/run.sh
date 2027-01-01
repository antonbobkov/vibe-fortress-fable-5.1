#!/usr/bin/env bash
# NOT FOR MASTER: SCRIPT=count ARMS=base=<c>,mend=<c> PART=0 OF=4 ARGS=3600 [OLD=1: the 48 saves of t-dithering-probe too]
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; names=()
if [ "${OLD:-}" = 1 ]; then git fetch -q --depth 1 origin t-dithering-probe && git archive FETCH_HEAD test/perf/dither/saves | tar -x && mv test/perf/dither/saves/* test/perf/paths/saves/; fi
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  mkdir -p "$ROOT/../arm-$n/test/perf/paths"; cp test/perf/paths/*.ts "$ROOT/../arm-$n/test/perf/paths/"
  (cd "$ROOT/../arm-$n" && npx esbuild "test/perf/paths/$SCRIPT.ts" --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
done
i=0; list=()
for s in test/perf/paths/saves/${ONLY:-}*.deepholm; do if ((i % ${OF:-1} == ${PART:-0})); then for n in "${names[@]}"; do list+=("$ROOT/../$n.mjs $s ${ARGS:-3600} $OUT/$SCRIPT.jsonl $n"); done; fi; i=$((i + 1)); done
printf '%s\n' "${list[@]}" | xargs -P "${AT_ONCE:-4}" -L 1 node --max-old-space-size=3500; s=$?; wc -l "$OUT/$SCRIPT.jsonl"; exit $s
