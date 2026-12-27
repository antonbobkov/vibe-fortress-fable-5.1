# T-1830 A stockpile keeps one empty barrel, not many

**Source:** the owner, 2026-12-27: "For stockpiles: don't put too many empty barrels. Just one extra empty barrel at a time. I.e. if stockpile has enough stuff to fill out 5 barrels, have 6 barrels total: only one extra empty one".

Today a stockpile fetches as many barrels as its wanted number says (`StockpileStore.defaultBarrels`, `requestContainers` in `src/systems/items/hauling.ts`), full or not.

## Done when

A stockpile has as many barrels as its goods fill, and one empty one; the wanted number is the most it may have.

## Progress

2026-12-27, paused for the quota. Done: the rule (`requestContainers`, `packWaiting`, `canFetch`, `eachFree`, `sendSpares` in `hauling.ts`; `emptiesIn`, `noneComing` in `stockpiles.ts`), the editor's words, the specification (13, 14, items, jobs-and-hauling, panels, components), `test/unit/items/t1830-one-empty-barrel.test.ts`, the probe `test/perf/t1830_barrels_probe.test.ts`.

Next:
1. Measurements: GitHub runs 52174657533 (before, branch t-one-barrel-probe-base) and 52174660415 (after, branch t-one-barrel-probe, at dd843b589: before the last tightening of which barrels may be taken, so run it again on the newest code). Played saves: `out/scratch/saves.sh` in the worktree, stopped part way; only the base's s18 is done.
2. `maxFreeRoom` does not leave out a container another stockpile is fetching, as `scanContainers` does now: make them agree.
3. Merge origin/t-batch-next, static checks, the tests named in the task, `ci.yml` once, delete both probe branches and the worktree t-one-barrel-base.
