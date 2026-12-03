# T-872 — The three-year script cannot put its gate back after breakers took the gatehouse floor

**Source:** [T-827's work file](../archive/tasks/T-827-siege-breakers-pacing.md), its six-year probe of `playtest-1126-p2` at peril 2 (runs 46979927491 at `44e7389c` and 46997277269 at `2f28f6d4`) · **Size:** M · **Needs:** — · **Status:** open

## Why

The six-year probe (`test/perf/t827_six_year_probe.test.ts`, every siege-breaker row on) stopped in Year 6 both times it played `playtest-1126-p2`. Map 48 by 48: the gate's two doors stand at (21,3,34) and (21,5,34), and the gatehouse stair (the script's `gatehouseStairsTile`) between them at (21,4,34).

- Day 449 (Year 5): the siege's sapper broke through into (21,4,33), the stair shaft under the gatehouse. 15 dwarves died on days 449 and 450. The script walled the tunnel on day 456 at (22,4,33).
- Day 640: a raid's powder crew misfired past half packed at the north door, a 3×3×1 slab centred on (21,2,34) that cleared 9 tiles (`PowderMisfired`, `slab`, 2 Gloam caught).
- Day 641: (21,4,34) was `Open`, with `StairsDown` under it at (21,4,33). The script's station order to it was refused (`bad_placement`). The first run threw there; since `2f28f6d4` the script notes `three_years_post_unstandable` and goes on.
- Day 642: the script placed the gate's south door again at (21,5,34) and `PlaceBuilding` was refused (`bad_placement`), which throws. No three-year timeline reaches this: the T-827 paired sweep passed with 0 of 80 timelines moved, and every seed job but `p4-2` shift 100 (an invariant failure on master too) passed.

The misfire's slab covers y 1 to 3 on level 34, so it did not clear (21,4,34) or (21,5,34) itself. It is not yet known what made the stair tile open and the south door's tile unbuildable: the sapper's stair cut on day 449 (a tunnel changes a level with stairs on both tiles, 18 § Siege breakers, diggers), the script's own tunnel walling, or a blast.

## What to do

- Trace `playtest-1126-p2` at peril 2 from day 440 to day 642 with every siege-breaker row on (the probe's case `playtest-1126-p2:2:1`, on Actions). Log each `TilesChanged` and each script command that touches the gatehouse tiles (21,3..5,33..34), and find what turned (21,4,34) to `Open` and why the door at (21,5,34) cannot be placed.
- Fix whichever side is wrong. If the rules are right (a tunnel or a blast may take a gatehouse floor), the script answers as a player would: it puts the floor back (a built floor, or the stair again) before it puts the door back, and it never throws on a gate tile a breaker took.
- Re-run the probe case and check that it plays all six years.
