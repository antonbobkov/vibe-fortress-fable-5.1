#!/usr/bin/env bash
# NOT FOR MASTER: WHAT="save:first:span,...": ways.ts on this tree.
set -euo pipefail
mkdir -p out; npx esbuild test/perf/speed/ways.ts --bundle --platform=node --format=esm --outfile=../ways.mjs --log-level=error
for w in ${WHAT//,/ }; do IFS=: read -r s f n <<< "$w"; node ../ways.mjs "test/perf/speed/saves/$s.deepholm" "$f" "$n" | tee -a out/ways.txt; done
