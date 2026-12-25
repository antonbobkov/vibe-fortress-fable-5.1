#!/usr/bin/env bash
# NOT FOR MASTER: T-1595. Every arm (name=commit) in turn on this machine. Settings by env:
#   ARMS="old=f97987247 new=10c397dd3"   GEN_SAVED="seeds the first arm plays with saves"   GEN_BOTH="seeds every arm plays and times"
#   SAVES_RUN=<run id whose saves are taken instead of playing>   PASSES=4   TICKS=2000   DROP_PASSES=3
set -uo pipefail
ROOT=$PWD; OUT=$ROOT/out; mkdir -p "$OUT/saves"
ARMS=${ARMS:-"old=f97987247 new=10c397dd3"}
names=()
for a in $ARMS; do
  n=${a%%=*}; c=${a#*=}; names+=("$n")
  [ -d "$ROOT/../arm-$n" ] || { git cat-file -e "$c^{commit}" 2>/dev/null || git fetch -q --depth 1 origin "$c"; git worktree add -q --detach "$ROOT/../arm-$n" "$c"; ln -s "$ROOT/node_modules" "$ROOT/../arm-$n/node_modules"; }
  cp "$ROOT/test/perf/tick_cost_probe.test.ts" "$ROOT/../arm-$n/test/perf/"
  echo "$n $(git -C "$ROOT/../arm-$n" rev-parse HEAD)" | tee -a "$OUT/arms.txt"
done
first=${names[0]}; last=${names[-1]}
probe() { # arm mode name [env...]
  local arm=$1 mode=$2 name=$3; shift 3
  echo "$(date +%T) $arm $mode $name"
  (cd "$ROOT/../arm-$arm" && env TC_SIDE="$arm" TC_MODE="$mode" "$@" npx vitest run -c vitest.perf.config.ts test/perf/tick_cost_probe.test.ts > "$OUT/log-$name.txt" 2>&1) || { echo "FAILED $name"; tail -40 "$OUT/log-$name.txt"; FAIL=1; }
}
FAIL=0
if [ -n "${SAVES_RUN:-}" ]; then
  mkdir -p in && gh run download "$SAVES_RUN" -n timing -D in && cp -r in/saves/. "$OUT/saves/" && cp in/species-*.txt "$OUT/" && grep '"kind":"save"' in/gen.jsonl > "$OUT/gen.jsonl"
  ls "$OUT/saves"/*
fi
for n in "${names[@]}"; do [ -f "$OUT/species-$n.txt" ] || probe "$n" species "species-$n" TC_OUT="$OUT/species-$n.txt"; done
for s in ${GEN_SAVED:-}; do
  probe "$first" gen "gen-$first-$s" TC_SEEDS="$s" TC_SAVE=1 TC_SAVES="$OUT/saves/$first" TC_OUT="$OUT/gen.jsonl" TC_END="${END:-336}"
  case " ${GEN_BOTH:-} " in *" $s "*) probe "$last" gen "gen-$last-$s" TC_SEEDS="$s" TC_SAVE=1 TC_SAVES="$OUT/saves/$last" TC_OUT="$OUT/gen.jsonl" TC_END="${END:-336}";; esac
done
for s in ${GEN_WHOLE:-}; do for n in ${WHOLE_ARMS:-}; do probe "$n" gen "whole-$n-$s" TC_SEEDS="$s" TC_SAVES="$OUT/nosaves" TC_OUT="$OUT/whole.jsonl" TC_END="${END:-336}"; done; done
if [ ! -f "$OUT/list-old.txt" ]; then node "$ROOT/test/perf/tick-cost-pick.mjs" "$OUT" "$first" "${OWN_SIDE:-$last}" "$ROOT"; fi
cat "$OUT"/list-*.txt
for ((p = 0; p < ${PASSES:-4}; p++)); do
  if ((p % 2 == 0)); then order=("${names[@]}"); else order=(); for n in "${names[@]}"; do order=("$n" "${order[@]}"); done; fi
  for n in "${order[@]}"; do probe "$n" replay "replay-$n-$p" TC_PASS=$p TC_LIST="$OUT/list-old.txt" TC_OUT="$OUT/replay.jsonl" TC_TICKS="${TICKS:-2000}"; done
done
if [ -n "${OWN_ARMS:-}" ]; then
  ls "$OUT/saves/${OWN_SIDE}"/*-d[23]*.deepholm | grep -v raid > "$OUT/list-late.txt"
  for ((p = 0; p < ${PASSES:-4}; p++)); do
    order=($OWN_ARMS); ((p % 2 == 1)) && order=("${order[1]}" "${order[0]}")
    for n in "${order[@]}"; do probe "$n" replay "late-$n-$p" TC_PASS=$p TC_LIST="$OUT/list-late.txt" TC_OUT="$OUT/late.jsonl" TC_TICKS="${TICKS:-2000}"; done
  done
fi
if [ "${DROP_PASSES:-3}" != 0 ] && [ -s "$OUT/list-new.txt" ]; then for ((p = 0; p < ${DROP_PASSES:-3}; p++)); do
  probe "$last" replay "own-$p" TC_PASS=$p TC_LIST="$OUT/list-new.txt" TC_OUT="$OUT/own.jsonl" TC_TICKS="${TICKS:-2000}"
  probe "$last" replay "own-dropped-$p" TC_SIDE="$last-dropped" TC_DROP="$OUT/species-$first.txt" TC_PASS=$p TC_LIST="$OUT/list-new.txt" TC_OUT="$OUT/own.jsonl" TC_TICKS="${TICKS:-2000}"
done; fi
if [ "${PROFILE:-1}" = 1 ]; then
  for n in "${names[@]}"; do probe "$n" profile "profile-$n" TC_LIST="$OUT/list-old.txt" TC_OUT="$OUT/profile.jsonl" TC_TICKS="${TICKS:-2000}"; done
  [ -s "$OUT/list-new.txt" ] && probe "$last" profile "profile-own" TC_SIDE="$last-own" TC_LIST="$OUT/list-new.txt" TC_OUT="$OUT/profile.jsonl" TC_TICKS="${TICKS:-2000}"
fi
exit $FAIL
