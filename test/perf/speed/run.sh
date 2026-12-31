#!/usr/bin/env bash
# NOT FOR MASTER: t-speed-1230. PART=ticks|page|screens, SAVES=a,b, MODES=calm,hearth, TICKS=2000, PASSES=4: both codes in turn on one machine.
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; FAIL=0
ARMS=${ARMS:-base=bf61c49d761a1f480992af954c69193cd27c43d7,now=a2311fdfacd1e7df986ec91f0d2fd61113f0b594}; names=()
for a in ${ARMS//,/ }; do
  n=${a%%=*}; c=${a#*=}; names+=("$n")
  if [ ! -d "$ROOT/../arm-$n" ]; then
    git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  fi
  echo "$n $(git -C "$ROOT/../arm-$n" rev-parse HEAD)" | tee -a "$OUT/arms.txt"
  mkdir -p "$ROOT/../arm-$n/test/perf/speed"; cp test/perf/speed/pairs.ts "$ROOT/../arm-$n/test/perf/speed/"
  if [ "$PART" = ticks ]; then (cd "$ROOT/../arm-$n" && npx esbuild test/perf/speed/pairs.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
  else (cd "$ROOT/../arm-$n" && npx vite build --mode test $([ "$PART" = screens ] && echo --minify false) --outDir "$ROOT/../dist-$n" > /dev/null 2>&1) || exit 1; fi
done
if [ "$PART" != ticks ]; then node node_modules/@playwright/test/cli.js install --with-deps chromium > /dev/null 2>&1; export CHROME=$(node -e "console.log(require('@playwright/test').chromium.executablePath())"); fi
for ((p = 0; p < ${PASSES:-4}; p++)); do
  o=(); for n in "${names[@]}"; do if ((p % 2 == 0)); then o+=("$n"); else o=("$n" "${o[@]}"); fi; done
  for s in ${SAVES//,/ }; do for m in ${MODES//,/ }; do for n in "${o[@]}"; do
    f=test/perf/speed/saves/$s.deepholm
    case $PART in
      ticks) node "$ROOT/../$n.mjs" "$f" "$m" "${TICKS:-2000}" "$n" "$p" "$OUT/ticks.jsonl" || FAIL=1 ;;
      page) timeout 400 node test/perf/speed/page.mjs "$ROOT/../dist-$n" "$f" "$m" "${TICKS:-600}" "$n" "$p" "$OUT/page.jsonl" || FAIL=1 ;;
      screens) echo "== $n $p $s"; ONLY=${ONLY:-map,units,stocks,orders,military,threats} PASSES=${EACH:-2} node test/perf/slow-screens.mjs "$ROOT/../dist-$n" "$f" "$OUT/screens-$n-$s-$p.json" graphics || FAIL=1 ;;
    esac
  done; done; done
done
exit $FAIL
