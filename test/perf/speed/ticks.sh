#!/usr/bin/env bash
# NOT FOR MASTER: t-speed. ARMS="base=<sha> head=<sha>" in turn on one machine.
#   GEN="seeds the first arm plays and saves"; without it only the committed saves, which the base cannot load, by OWN_ARMS.
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT/saves"
ARMS=${ARMS:-"base=481e2897528393f5e2191e07a510fd19290eba14 head=e47b2873e2779612f9a4374077cd66503a476449"}
ARMS=${ARMS//,/ }; GEN=${GEN:-}; GEN=${GEN//,/ }; OWN_ARMS=${OWN_ARMS:-}; OWN_ARMS=${OWN_ARMS//,/ }
names=(); FAIL=0
for a in $ARMS; do
  n=${a%%=*}; c=${a#*=}; names+=("$n")
  git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" FETCH_HEAD || exit 1; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"
  cp "$ROOT/test/perf/speed_probe.test.ts" "$ROOT/../arm-$n/test/perf/"
  echo "$n $(git -C "$ROOT/../arm-$n" rev-parse HEAD)" | tee -a "$OUT/arms.txt"
done
probe() { local arm=$1 mode=$2 name=$3; shift 3; echo "$(date +%T) $arm $mode $name"
  (cd "$ROOT/../arm-$arm" && env TC_SIDE="$arm" TC_MODE="$mode" TC_EACH=1 "$@" npx vitest run -c vitest.perf.config.ts test/perf/speed_probe.test.ts > "$OUT/log-$name.txt" 2>&1) || { echo "FAILED $name"; tail -40 "$OUT/log-$name.txt"; FAIL=1; }; }
turns() { # pass names...: the order turned round at each pass
  local p=$1; shift; local o=(); if ((p % 2 == 0)); then o=("$@"); else for n in "$@"; do o=("$n" "${o[@]}"); done; fi; echo "${o[@]}"; }
first=${names[0]}
if [ -n "$GEN" ]; then
  for s in $GEN; do probe "$first" gen "gen-$s" TC_SEEDS="$s" TC_SAVE=1 TC_SAVES="$OUT/saves" TC_OUT="$OUT/gen.jsonl" TC_END="${END:-336}"; done
  node "$ROOT/test/perf/speed/pick.mjs" "$OUT" "$ROOT"
  cat "$OUT/list.txt"
  for ((p = 0; p < ${PASSES:-4}; p++)); do for n in $(turns $p "${names[@]}"); do probe "$n" replay "replay-$n-$p" TC_PASS=$p TC_LIST="$OUT/list.txt" TC_OUT="$OUT/replay.jsonl" TC_TICKS="${TICKS:-2000}"; done; done
  for ((p = 0; p < 2; p++)); do for n in $(turns $p "${names[@]}"); do probe "$n" load "load-$n-$p" TC_PASS=$p TC_LIST="$OUT/list.txt" TC_OUT="$OUT/load.jsonl"; done; done
  for n in "${names[@]}"; do probe "$n" profile "profile-$n" TC_EACH=0 TC_LIST="$OUT/list.txt" TC_OUT="$OUT/profile.jsonl" TC_TICKS="${TICKS:-2000}"; done
fi
if [ -n "$OWN_ARMS" ]; then
  ls "$ROOT"/test/perf/speed/saves/*.deepholm > "$OUT/list-own.txt"
  ls "$ROOT"/test/perf/speed/saves/*-away.deepholm "$ROOT"/test/perf/speed/saves/camp-weak.deepholm > "$OUT/list-away.txt"
  for ((p = 0; p < ${PASSES:-4}; p++)); do for n in $(turns $p $OWN_ARMS); do probe "$n" replay "own-$n-$p" TC_PASS=$p TC_LEAD=0 TC_LIST="$OUT/list-own.txt" TC_OUT="$OUT/own.jsonl" TC_TICKS="${TICKS:-2000}"; done; done
  for ((p = 0; p < 2; p++)); do for n in $(turns $p $OWN_ARMS); do
    probe "$n" load "ownload-$n-$p" TC_PASS=$p TC_LIST="$OUT/list-own.txt" TC_OUT="$OUT/load.jsonl"
    for m in 300 700 1100; do probe "$n" load "mid$m-$n-$p" TC_PASS=$p TC_MID=$m TC_LIST="$OUT/list-away.txt" TC_OUT="$OUT/load.jsonl"; done
  done; done
  for n in $OWN_ARMS; do probe "$n" profile "ownprofile-$n" TC_LIST="$OUT/list-own.txt" TC_OUT="$OUT/profile.jsonl" TC_TICKS=1200 ; done
fi
rm -rf "$OUT/saves.keep"; exit $FAIL
