#!/usr/bin/env bash
# NOT FOR MASTER: ARM=<commit>, WHAT="save:first:span ...", LOADS: profiles.
set -euo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"
git fetch -q --depth 1 origin "$ARM"; git worktree add -q --detach "$ROOT/../arm" FETCH_HEAD; ln -s "$ROOT/node_modules" "$ROOT/../arm/node_modules"
mkdir -p "$ROOT/../arm/test/perf/speed"; cp test/perf/speed/*.ts "$ROOT/../arm/test/perf/speed/"
(cd "$ROOT/../arm" && npx esbuild test/perf/speed/prof.ts --bundle --platform=node --format=esm --outfile="$ROOT/../prof.mjs" --log-level=error)
for w in ${WHAT//,/ }; do IFS=: read -r s f n <<< "$w"
  node "$ROOT/../prof.mjs" "test/perf/speed/saves/$s.deepholm" "${LOADS:-10}" "$f" "$n" "$OUT"
  COUNT=1 node "$ROOT/../prof.mjs" "test/perf/speed/saves/$s.deepholm" 3 "$f" "$n" "$OUT"
done
