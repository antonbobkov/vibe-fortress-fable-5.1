# T-864 — A haul to a stockpile stands blocked unreachable for 2,200 ticks on p2-5

**Closed:** 2026-12-02, in 0387de86, 1c28d629, 9d0a0341, 124c7fce.

**Source:** [T-844](T-844-stalled-gate-swap.md)'s paired sweep on master 6b871bb1 (run 46773045487, job `sweep (p2-5, 0)`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p2-5` at shift 0, with T-844 and T-846 merged, T-176's invariant fails:

`job.unreachable-anchor-beside (haul_to_stockpile) from tick 206400: job 4786 haul_to_stockpile blocked unreachable for 2200 ticks (failedWalk false, workTile 76347), target entity 184550205`

The base sweep on 5fddca1c ran this seed-shift clean. T-844 moves 25 of 28 peril-2 timelines (the test player swaps its gate doors sooner), so this is most likely an existing fault that a new timeline reaches, not T-844's own. The name says the job's anchor stands beside an unreachable spot, and `failedWalk false` says no walk was tried. Candidates:
- the item lies in a pocket that a locked door, a forbidden area (T-859 changed how inputs behind forbidden tiles are found) or a wall closes off;
- the job is retried as blocked without being given back.

## What to do

- Trace `three-years-p2-5` at shift 0 on GitHub, from tick 204000 to 206400. Record where the item lies, the stockpile, the doors and forbidden tiles between them, and the job's claims, blocks and retries.
- Fix the cause (jobs and hauling, 11 and 13) or, if the item really can't be reached, have the job give it up the way the spec says. Add a unit test.
- If it changes a timeline, run a paired sweep with base 46659523366.

## Trace

Probe `test/perf/t864_haul_probe.test.ts` (`T864_PROBE=1`; seed, peril, shift, window and the ids by `T864_SEED`, `T864_PERIL`, `T864_SHIFT`, `T864_FROM`, `T864_TO`, `T864_JOB`, `T864_ITEM`, `T864_BIN`, `T864_SP`, `T864_TILE`), Measure run 46832577809 at `0387de86` (master `531b5aef` and the probe). It plays the sweep's timeline and finds the same fault at the same tick, 206,400.

- t189,072: the item, 5 dimcap (`plant_food`), is made at 40,11,31. t189,701: haul 4786 is made into bin 50331780, which lies at 27,6,33 on stockpile 16777307 (19 tiles). Its work tile is the bin's tile. The stockpile is busy (`StockpileFull` again and again, four to six hauls bound for the bin), so the haul stays open for 14,000 ticks.
- t202,800: the test player resizes the stockpile to 12 tiles, leaving 27,6,33 out, and places a wall on 27,6,33 in the same tick. The bin now lies on no stockpile, so 13 hauls it away (job 5187, t203,310 to t203,629) to stockpile 50331810 at 19,5,27, and later moves it again (job 5204). Haul 4786 and three other hauls into the bin (4947, 4967, 5116) keep their reservations and their work tile 27,6,33.
- t204,061: a hauler claims 4786 and sets off for the item. t204,080: the wall is built (`TilesChanged [27,6,33]`). 13's `groundChanged` cancelled a haul whose work tile nobody could stand on any more only when that tile was a stockpile or dump tile (T-536), and 27,6,33 had left the stockpile 1,280 ticks earlier. So nothing cancelled it.
- t204,181: the job gives its item back and is blocked `unreachable`. Its only stand tile is a wall, so no walk is ever tried (`failedWalk false`). It is retried about every 100 ticks for good, and the invariant fires a day later.

Cause: the rule cancels hauls on a stockpile or dump tile, but a haul's work tile need not be one. A haul into a container waits at the tile the container lay on when the haul was made, and that tile may have left the stockpile since (here) or the container may have moved off it. A haul set aside (T-677) goes to a tile in no zone at all. Nothing on these timelines involves a door or a forbidden tile.

## Decision

Decided here, no owner question: **a haul or dump job whose work tile nobody can stand on any more is cancelled with `target_invalid` wherever that tile lies.** `Hauling.groundChanged` now looks at every changed tile, not only stockpile and dump tiles. The slot is released, a carried item is dropped, and the item finds another home, as T-536 does. 13 § Stockpiles and § Events consumed say so. A haul into a built chest, filled from beside it, has `workTile 'adjacent'` and is not affected.

Unit test: `test/unit/items/t864-moved-bin-walled.test.ts`. It covers a haul into a bin whose tile leaves the stockpile and is walled (the wall sets the bin down beside it), and a haul set aside to a tile in no zone that is walled. Both fail without the fix.

Not changed: a haul into a container that is moved off its stockpile still walks to where the container lay, and leaves the item on the ground there (the T-132 rule). It no longer gets stuck, but it wastes a trip. Filed as [T-868](../../work/T-868-haul-follows-moved-container.md).

## Measured

- Paired sweep: run 46833089810 at `1c28d629` (branch on master `531b5aef`) against base run 46773045487 at `37a83c33`. **16 of 80 timelines moved. Deaths -0.75 (± 2.88, -0.26 noises), living -0.75 (-0.08 noises), 7 rises against 6 falls. Verdict `pass`;** no group reaches 1.5 noises. The largest movers go both ways (p2-1 shift 0 -7 deaths, p2-5 shift 150 +6). Every seed job passed its invariants, `three-years-p2-5` shift 0 among them; the haul is now cancelled when the wall goes up.
- Annual instrument: run 46833097982 at `1c28d629`. Pooled median 13, worst 9.75, living 154.63; `pass`.
- Defence check (`defence_seeds`): run 46833094129 at `1c28d629`. Turned back 6.88 of 8, a soldier killed 6.25; `pass`.
- CI (`ci.yml`): run 46833103066 at `1c28d629`, `success`.
- Local: typecheck, lint on the changed files, `strings:check`, `content:check`, `docs:check`, and `test/unit/items/t864-moved-bin-walled.test.ts`, `test/unit/t536-walled-slot.test.ts`, `test/unit/items/hauling.test.ts`, `test/unit/t331-invariants.test.ts` all pass.
