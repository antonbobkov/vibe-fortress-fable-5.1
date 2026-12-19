# T-1257 — Decide: a planting job takes one seed, not the whole stack

**Closed:** 2026-12-19, in 126ce7302.

**Source:** T-1252 · **Size:** S · **Needs:** the owner's call · **Status:** open

## Why

A `plant` job reserves its seed with `findItems`, which takes a whole item: the first farmer reserves the whole stack it finds (seeds stack to 50), carries it to the tile, sows one seed and leaves the rest on the tile, free, where the next job finds it first. So a plot is sown tile by tile from one "bag" (logged in `docs/fun-features.md`). Its cost: with several farmers, one stack is sown by one farmer at a time; the others' jobs wait `missing_input` until the stack is put down. Its gain: a lone farmer walks to the stockpile once, not once a seed.

T-1252 tried one seed per job (`data.inputUnits: true` on the `plant` job, so `findUnits` splits a seed off the stack, as builds and treatments do; the fertilizer input likewise). Measured locally and on CI run 49780446932:
- `pl_cave_cycle`: one novice farmer sowed 10 seeds in 1.3 days, against under one with the bag (about 115 ticks a seed against 45); its `plantedTick < 1 day` check fails.
- `t489-forbidden-stand`: its farmer needs more than the six hours the test gives it for two tiles.
- `defence_year` parted and lost a dwarf on day 31 (killed, no killer, outdoors); not traced.
- The `iso/creatures-work` golden: the farmer carries one of the two seeds; the other stays where it lay.

## What to decide

- Keep the bag (now) or take one seed per job. If one seed: a paired sweep (studies on and off) must show it costs nothing, the death on `defence_year` must be traced, and the two tests above get their expectations moved. T-1252's count already handles both (a job holding one seed counts as the work file says).

## Decision

2026-12-19, by the owner (decisions page): keep the bag. A planting job keeps taking the whole seed stack, sows one seed and leaves the rest for the next job, as logged in `docs/fun-features.md`. No change to the code.
