# T-1753 — They go into the water, turn round, and go in again

**Source:** [play-test 54](../../reports/audits/2026-12-26-playtest-54.md), finding 1 · **Kind:** fault · **Severity:** high: it takes the whole hall's miners and tells nobody · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

Anything that lies in water three deep, or any work there, calls dwarf after dwarf in, and none of them ever does it.

1. **The drowned miner's pick.** Dain Hawkmark drowned in his cistern and his steel pick lay beside him. When the water had fallen to 3, every miner who wanted a pick for a dig elsewhere in the hall went in for that one. The dig stood "open 8 days". Thurid was in and out for so long that the log had a line for it: "Thurid Ashbrook is miserable: 'I have not talked to anyone in a while …'"
2. **A plate being built.** Two dwarves walked up and down in the cistern for a whole day, hour by hour "Build", "Leaving the water", "Dig", "Leaving the water".
3. **One mechanism.** The hall's only loose mechanism lay in the same water. "Link mechanism" was taken by at least five dwarves in 14 days. I followed one: down, two tiles from it, back up, and to bed.

Jobs shows a name beside the job each time, so it looks as if it were being done. I found the cause only by following a dwarf tile by tile.

## Cause

- `waterDanger` (`src/systems/dwarves/fire.ts:31`): water at `FLUID_WADE_LEVEL` (3) is danger to a dwarf who **stands** in it, and none to one who walks. So he walks in, stops to work or to pick the thing up, and flees.
- `fleeFire` (`src/systems/dwarves/brain.ts`, about line 1183) gives the job back with `ctx.jobs.interrupt(id, true)`, which keeps no memory of why.
- `enterable` (`src/systems/jobs/board.ts:525`) and the item search in `reserveInputs` (1176) ask only whether a walker may pass, and at 3 he may. So the board offers the same job, with the same item, at once.

## How to reproduce

Saves in `out/t-playtest-54-saves/`: `p25-link` (the mechanism; run a day and follow "Link mechanism"), `p21-plate-in-water` (the plate), `p22-spring3` (the pick; the dig at (43,52,z28)).

## What to do (own pick)

- A stand tile, an item or a tool in water of `FLUID_WADE_LEVEL` or more is out of reach for a job. `FluidsChanged` already wakes the jobs that wait for a way.
- The reason says it: "under water (3/7) at (31,45,z26)", in Jobs, and at the head of the job's own lines.
- Walking through water at 3 stays as it is.

## Done when

On the three saves nobody goes in, the dig and the link take another pick and another mechanism or say "under water", and when the cistern is drained the work is done. A test for each: a stand, an input, a tool.
