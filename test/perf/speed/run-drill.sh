#!/usr/bin/env bash
# NOT FOR MASTER: ARMS=base=<c>,mend=<c>, SAVES=a,b, TICKS: drills on both, the hashes compared.
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT"; FAIL=0; names=()
for a in ${ARMS//,/ }; do n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  echo "$n $(git -C "$ROOT/../arm-$n" rev-parse HEAD)" | tee -a "$OUT/arms.txt"
  mkdir -p "$ROOT/../arm-$n/test/perf/speed"; cp test/perf/speed/drill.ts "$ROOT/../arm-$n/test/perf/speed/"
  (cd "$ROOT/../arm-$n" && npx esbuild test/perf/speed/drill.ts --bundle --platform=node --format=esm --outfile="$ROOT/../$n.mjs" --log-level=error) || exit 1
done
for s in ${SAVES//,/ }; do for v in "plain 1" "doors 1" "plain 0"; do set -- $v
  for n in "${names[@]}"; do node "$ROOT/../$n.mjs" "test/perf/speed/saves/$s.deepholm" "${TICKS:-3000}" "$1" "$2" "$OUT/drill.jsonl" "$n" & done; wait
done; done
node -e '
const rows=require("fs").readFileSync("out/drill.jsonl","utf8").trim().split("\n").map(JSON.parse); const by={}; let bad=0;
for(const r of rows) (by[[r.save,r.mode,r.needs]]??=[]).push(r);
for(const k in by){const [a,b]=by[k]; const at=a.hashes.findIndex((h,i)=>h!==b?.hashes[i]); if(at>=0||!b)bad++; console.log(k, at<0?"the same in all "+a.hashes.length:"DIFFERS from tick "+(at+1)*50, "hostile",a.hostile,JSON.stringify(a.did));}
process.exit(bad?1:0)' | tee "$OUT/verdict.txt"; exit ${PIPESTATUS[0]}
