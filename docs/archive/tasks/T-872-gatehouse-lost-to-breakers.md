# T-872 — The three-year script cannot put its gate back after breakers took the gatehouse floor

**Closed:** 2026-12-03, in 6ea032c7, ac47f6a8, 3c6eb332, ab840fa8.

**Source:** [T-827's work file](T-827-siege-breakers-pacing.md), its six-year probe of `playtest-1126-p2` at peril 2 (runs 46979927491 at `44e7389c` and 46997277269 at `2f28f6d4`) · **Size:** M · **Needs:** — · **Status:** open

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

## Cause (the agent, 2026-12-03)

- **On current master the fault no longer comes.** The probe case on d99ec031 (run 47066098556) played all six years: its Year 5 differs (the sapper broke in beside the shaft at (22,4,33), a powder crew's face misfire at the north door), and no blast reached the stair.
- **At T-827's commit it comes as before, and the journal shows it.** 2f28f6d4 with the gate journal and this fix cherry-picked (branch `t872-repro`, run 47083981582) plays the same timeline: the sapper broke in on day 449 at (22,4,33), the script walled it on day 456. On day 640 the powder crew's charge misfired past half packed at the north door: the slab at (21,2,34) cleared 9 tiles (tick 767820). Within 20 ticks (tick 767840, the journal looks every 20) a second blast followed, a one-keg cube standing on level 33 (x 21 to 23, y 2 to 4, levels 33 to 35): the probe logs only `hostile` blasts, so it is most likely the crew's own carried powder set off by the misfire. It opened both door tiles (21,3,34) and (21,5,34), the stair's top (21,4,34) and the walls on x 22, and left (21,4,33), the level under the stair's top, a stair down (03 § Blasting: the lowest level keeps its way down, the levels above open).
- **The rule had a gap.** Nothing could be placed on that open top: a floor there is a construction, under which no stair is carved, and a down or up/down stair needed a floor over open space. So the gatehouse stair could never be put back, by the script or a player, and the south door, wanting a floor between two walls, was refused (`bad_placement`), which threw.

## Decisions (the agent, 2026-12-03)

- **A down or up/down stair also goes on an open tile over a stair** (the `floor_over_open` rule; 14 § Constructions, the `on` column of `stairs_down` and `stairs_updown`, 03 § Blasting, the build tool's rule text "needs a floor over open space, or open space over stairs"). A stairwell a blast opened is built again over the stair it left, level by level, from beside it (a stair over open is built from an adjacent tile), and the stair under it is re-carved to lead both ways: the blast cleared its `constructed` flag, so `stairs_updown` takes it, its miner standing on the stair built over it (03's extra stand tile). No new rule for the blast itself: a blast opening what is above its lowest level is right.
- **The script puts the gate's ground back** (`keepGateGround`, once the gate has stood, ahead of routine work at `KIT_FIRST` as a door put up again is): a floor on each door tile left open; each open level of the gatehouse stair over a stair gets its stair again (down on top, up/down below); a level under a stair that leads down to it and has lost its way up (a stair down, or a floor) is carved to lead up again. Walls over open were already placed again by `keepGateWalls` (a wall goes on an open tile its neighbours support).
- **A gate door is placed only where its ghost accepts it**, so a door tile still waiting for its floor is looked at again rather than thrown on. The squad post on the opened stair stays a note (`three_years_post_unstandable`) until the stair is built.

## Measurements

- **The fix on the faulting timeline** (run 47083981582, `t872-repro`): on day 640 the script placed the floors at (21,3,34) and (21,5,34) and the stair at (21,4,34), and the walls again; by day 642 the floors, walls and stair were built and (21,4,33) re-carved to up/down stairs, and the doors went up after them. The case played all six years (Year 6: 5 dwarf deaths, 71 living at the end); the probe passed.
- **Paired sweep**: change 47084084163 (3c6eb332) against base 47065842145 (d99ec031, branch `t872-base`): **0 of 80 timelines moved**, deaths 170.5 → 170.5, living 1052.75 → 1052.75; verdict pass. No three-year timeline loses its gate's stair; the door's ghost test and the new upkeep read only. The jobs `sweep (p4-5, 50)` and `sweep (p4-4, 100)` failed in both sweeps on the same T-176 invariant (master's own, T-879 and T-880).
- **Defence** (8 seeds, run 47084095300, judged with `defence_year_seeds_verdict.test.ts`): pass, 6.50 of 8 raids turned back, a soldier killed in 6.63 of 8 (mean over the cadences).
- **Instrument** 47084107185: pooled median 13, worst 8.5, living 151.25, wildlife-free 9.13 (reference 12.94, 9.63, 151.88, 9.38); pass.
- **CI** 47084281587 at 3c6eb332: green, e2e 47 passed.
