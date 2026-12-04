# T-886 — A built wall that is removed, burned or melted over natural rock leaves an open tile nobody can stand on

**Closed:** 2026-12-04, in 217302db, fe864575.

**Source:** [T-880](T-880-plant-job-unreachable-p4-4.md)'s trace of `three-years-p4-4` at shift 100 (run 47177609626) · **Size:** S · **Needs:** — · **Status:** open

## Why

On p4-4 the three-year script closed a sapper's tunnel with a wooden wall on a dug farm-plot floor. When the wall burned (05 `burnOut`, "removed as a `remove` would"), the tile became `open` over the natural rock below. 03's `remove` turns a `wall` into `open`, and only a constructed *floor* over natural rock gives the natural floor back. The ice walls that melt (05) follow the same rule. An `open` tile over a natural wall cannot be stood on (22: `open` is impassable) and nothing falls through it, so it is a hole in the floor of a room that only a built floor mends. Two other paths treat the same wall differently: a wall a breaker breaks (`breakConstruction`) leaves a floor of the rock below, and so does the lowest level of a blast.

## What to do

- Decide whether a built wall over natural rock leaves that rock's floor when it is removed, burned or melted, as a broken wall does. If it does, change 03 § Designations (`remove`), 05's burn-out and melt, and their code, together. Check the systems that read the change: a zone's tiles qualify again (07, 14), support and collapse, and fluids.
- A unit test for each path.

## Decision

A construction taken down leaves what lay under it: a `floor` of the material of the wall beneath it, natural or built, where there is one, else `open`. This is the rule a ram's break (`breakConstruction`) and a blast's lowest level already followed, and `remove`, 05's burn-out and 05's melt now follow it too, through one helper (`floorUnderConstruction`, 03's transition rules) that all five share. It covers every construction kind `remove` takes (a wall, a floor, a fortification, an up stair or a ramp over a wall), and a built wall under it counts as a wall, as it did for the ram and the blast; a down stair or a construction over air still opens. The floor left is not `constructed`; a burned one goes out with ash. Decided by the orchestrator for the wall over natural rock; the extension to built walls under and to the other kinds is the same rule, so the five paths cannot disagree.

Readers checked: 07's plot tiles read 14's `zoneTileQualifies` live, so a soil floor given back is planted again; support counts a floor as support, so a construction beside or above the floor now stands where it would have collapsed (a collapse still opens its tile: a construction with a wall under it is supported); 04 lets fluid into `open` and `floor` alike and the wall below blocks both, so no fluid changes; 22's labels follow the kind change through the terrain API's dirty chunks.

## Measurements

| Gate | Run | Result |
|---|---|---|
| sweep, base (`t886-base`, be02a132) | 47301744911 | 79 of 80 jobs; `sweep (p4-5, 50)` fails as on master (T-879) |
| sweep, change (`t886-wall-floor`, 217302db) | 47301750064 | the same job fails, the same way |
| paired (`sweep:compare`) | 47301744911 → 47301750064 | **pass**: 9 of 80 timelines moved; deaths 175.25 → 178.75, +3.5 (0.85 noises); living 1051.75 → 1052.25, +0.5 (0.57 noises); rose 3, fell 4 (-0.38 noises). Largest mover p4-4 shift 50, 15 → 31 deaths (0 living both sides) |
| defence_seeds | 47301754366 | pass: raids turned back 6.50 of 8 (mean over the cadences) |
| instrument | 47301759130 | pass: pooled 13 against the reference 12.94; no bound exceeded |
| ci.yml | 47301763637 | green; e2e 47 passed |

Nothing reached 1.5 noises, so no mover was traced.
