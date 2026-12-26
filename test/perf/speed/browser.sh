#!/usr/bin/env bash
# NOT FOR MASTER: t-speed. Both builds in Chromium, in turn on one machine. ARMS=base=<sha>,head=<sha>  OWN_ARMS=head  PARTS=page,screens,pan
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"
ARMS=${ARMS:-base=481e2897528393f5e2191e07a510fd19290eba14,head=e47b2873e2779612f9a4374077cd66503a476449}; ARMS=${ARMS//,/ }; OWN_ARMS=" ${OWN_ARMS:-head} "; OWN_ARMS=${OWN_ARMS//,/ }; PARTS=",${PARTS:-page,screens,pan},"
node node_modules/@playwright/test/cli.js install --with-deps chromium > /dev/null 2>&1
export CHROME=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
names=()
for a in $ARMS; do
  n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  echo "$n $(git -C "$ROOT/../arm-$n" rev-parse HEAD)" | tee -a "$OUT/arms.txt"
  (cd "$ROOT/../arm-$n" && npx vite build --mode test --outDir "$ROOT/dist-$n" 2>&1 | grep kB | tee "$OUT/build-test-$n.txt"; npx vite build --outDir "$OUT/rel" 2>&1 | grep kB > "$OUT/build-release-$n.txt"; rm -rf "$OUT/rel"; npx vite build --mode test --minify false --outDir "$ROOT/plain-$n" > /dev/null 2>&1)
done
for ((p = 0; p < ${PASSES:-2}; p++)); do
  if ((p % 2 == 0)); then o=("${names[@]}"); else o=(); for n in "${names[@]}"; do o=("$n" "${o[@]}"); done; fi
  for n in "${o[@]}"; do
    own=; [[ "$OWN_ARMS" == *" $n "* ]] && own=$ROOT/test/perf/speed/saves
    if [[ $PARTS == *,page,* ]]; then echo "== page $n $p"; node test/perf/speed/page.mjs "$ROOT/dist-$n" "$OUT/page.jsonl" "$n" "$p" "$ROOT/test/fixtures" $own; fi
    if [[ $PARTS == *,screens,* ]]; then
      echo "== screens $n $p"
      for f in reference-fortress reference-fortress-furniture; do ONLY=map,dwarves,units,stocks,jobs,look PASSES=2 node test/perf/speed/screens.mjs "$ROOT/plain-$n" "test/fixtures/$f.deepholm" "$OUT/screens-$n-$f-$p.json" graphics; done
      [ -n "$own" ] && for f in peace film send camp-away; do ONLY=map,dwarves,units,raids,far,send,tale PASSES=2 node test/perf/speed/screens.mjs "$ROOT/plain-$n" "$own/$f.deepholm" "$OUT/screens-$n-$f-$p.json" graphics; done
      [ -n "$own" ] && [ $p = 0 ] && for f in peace film; do ONLY=map,dwarves,raids,far,tale PROFILE=1 node test/perf/speed/screens.mjs "$ROOT/plain-$n" "$own/$f.deepholm" "$OUT/profile-$n-$f.json" graphics; done
    fi
    if [[ $PARTS == *,pan,* ]]; then echo "== pan $n $p"; (cd "$ROOT/../arm-$n" && PAN_ZOOMS="1 2" GRAPHICS_GREP="the map moved" GRAPHICS_FRAME_OUT="$OUT/pan-$n-$p.json" node node_modules/@playwright/test/cli.js test -c playwright.perf.config.ts 2>&1 | tail -60); fi
  done
done
