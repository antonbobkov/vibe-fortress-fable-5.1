# T-880 — A plant job stays blocked unreachable beside its tile on three-years-p4-4 (master)

**Closed:** 2026-12-03, in d73e3021, 45fe4160.

**Source:** [T-875](T-875-cave-strip-zone-rejected.md)'s paired sweep: base run 47065842145 at master `d99ec031` (branch `t872-base`) and change run 47069156647, job `sweep (p4-4, 100)`, the same on both sides · **Size:** S · **Needs:** — · **Status:** open

## Why

The T-176 invariants fail at the end of `three-years-p4-4` at shift 100, on master and with T-875 alike (T-875 moved no timeline):

`job.unreachable-anchor-beside (plant) from tick 354000: job 9369 plant blocked unreachable for 1900 ticks (failedWalk false, workTile at), target tile 71595`

A plant job whose tile has a reachable neighbour is held `unreachable` for over 1,900 ticks.

## What to do

- Play the seed-shift on GitHub to tick 354,000 and find what holds the job (the tile's plot, a wall or door built beside it, a stale reachability answer). Fix the job's reach, or the invariant if the wait is designed.

## Cause

A trace of the seed-shift at master `59f2e7db` (run 47177609626, branch `t880-trace`, a watch of tile 71595 in `three_years_seeds.test.ts` that is not merged) gives the tile's history. Tile 71595 (27,3,31) was dug to a floor on day 131 and drawn into the farm plot 184550880 on day 160. On day 248 a Gloam sapper's tunnel broke in at 26,3,31 (`TunnelBroke`, `into` 71595). On day 252, with the alert Calm, the three-year script's `keepTunnelsWalled` built a wooden wall on that tile of the fortress, inside the plot. On day 292 the wall burned in the siege's fires. 05's `burnOut` removes a wooden construction as 03's `remove` would, and `remove` turns a wall into `open`, so the tile became `open` over the natural rock below (`FireOut` at t350013). The plot kept the tile. An hour later (t350061) the plants producer made `plant` job 9369 for it. Nobody can stand on an `open` tile, so the job was blocked `unreachable` from its first tick, while the plot's floors beside it were reachable.

The producer's test for a plantable tile had two cases: a built building covers it (T-355) or it is flooded to level 4 (T-855). A tile that no longer qualifies for the plot, here one whose floor is gone, passed both tests. 07 already kills a crop on such a tile ("a crop on a tile that stops qualifying … dies", `PlantsSystem.validate`, through 14's `zoneTileQualifies`), but the producer never asked the same question. The block was not a stale reachability answer, and the wait was not designed.

## Decision

- **A plot tile that has stopped qualifying is not plantable.** `PlantsProducer.unplantable` asks 14's `zoneTileQualifies('farm_plot', tile)` (a walkable floor of soil, mud or cave loam), as 07 does before it kills a crop on the tile. The producer then makes no `plant` job for the tile and cancels one it made (`target_invalid`). The building and flood tests stay, since a floor under furniture still qualifies. The tile stays in the plot and is planted again once it qualifies. A tile that is burning only for a while also fails the walkable test, so its job is cancelled and made again an hour after the fire. That costs nothing a player would see. (07 § Farm plots; environment.md's `plots (hourly)`.)
- **The invariant is right and stays.** The job could never be done.
- **The `open` tile left by a burned wall is 03's rule, and it is not changed here.** A built wall that is removed, burned (05) or melted (ice, 05) over natural rock leaves an `open` tile, which nobody can stand on and nothing falls through. A broken wall (`breakConstruction`) and a blast leave the rock's floor there instead. Whether removing a wall should leave the floor it was built on is a rule of its own, with costs for every system that reads the tile, so it is a follow-up: [T-886](../../work/T-886-removed-wall-leaves-open-tile.md).

## Measured

- Trace: run 47177609626 (branch `t880-trace` at `59f2e7db` with a tile watch; not merged). It reproduces the failure on master `59f2e7db`, with the same job, tile and tick.
- Paired sweep: run 47178621932 at `d73e3021` against base run 47176948013 at `59f2e7db` (master, branch `t880-base`). **2 of 80 timelines moved**; deaths 170.5 → 170 (-0.5, -1.43 noises), living 1052.75 → 1053.25 (+0.5, +1.43 noises); deaths rose in 0 seed-shifts and fell in 2. **Verdict `pass`.** The movers are `three-years-p4-4` at 100 (28 → 27 deaths), which is this case, and `three-years-p4-1` at 150 (13 → 12). `sweep (p4-4, 100)` passes its invariants now. `sweep (p4-5, 50)` still fails on both sides, and is [T-879](../../work/T-879-gloam-siege-loiters-p4-5.md)'s.
- Defence (`defence_seeds`): run 47178628373, verdict `pass`, 6.50 of 8 seeds turn every raid back (mean over the cadences).
- Instrument: run 47178634399, verdict `pass`; pooled row 13 | 8.5 | 9.63 | 151.25 | 9.13 | 0 | 0 | 0; no bound exceeded.
- CI (`ci.yml`): run 47178640269 at `d73e3021`, `success` (e2e: 47 passed).
- Local: typecheck, lint, `strings:check`, `content:check`, `interface:check`, `docs:check`; `test/unit/plants/` (with the new `t880-plot-tile-opened.test.ts`, which fails on the old producer both where it makes the job and on T-176's `job.unreachable-anchor-beside`), and the unit tests that play plots, plant jobs and the T-331 invariants (22 files, 144 tests).
