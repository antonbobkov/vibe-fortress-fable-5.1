# T-895 — `three-years-p4-2` at shift 0: a chest no dwarf reaches

**Closed:** 2026-12-05, in 8f182938.

**Source:** [T-890's work file](T-890-p4-4-seven-bedrooms.md), its paired sweep · **Size:** S · **Needs:** — · **Status:** open

## Why

`sweep (p4-2, 0)` fails its T-176 invariants on master `cd8f990c` (T-890's base sweep, run 47415997790) and on T-890's change (run 47421921807, the same world hash `0cd566ef42da0952`, so T-890 does not reach it): `container.no-work-tile (chest) from tick 388800: built chest 16777549 at 60708 holds 8 items, no tile beside it that a dwarf reaches, for 1400 ticks`. It passed in T-888's change sweep (run 47369698894, at 226724e7 on base 3e346e0e), so T-884 or T-887, merged since, moved the timeline onto it or caused it (T-887 lets a miner carve a stair from below; T-884 walls and paves soil beside dug tiles in front of the second line).

## What to do

- Replay the seed-shift on GitHub to tick 388,800 and find which chest it is (the hospital's, a bedroom's, a tomb's) and what closed its last reachable side: a wall the script built, a stair carved, a cave-in.
- Fix the script or the rule that walled it in, as a player would answer it.

## Cause

A script gap, not a rule: **with the second line locked, the halls behind it were two places.** A probe on `6dd351b2` (`test/perf/t895_chest_probe.test.ts` with `T895_PROBE=1`, p4-2 at shift 0; runs 47479117755 and 47480574352) found:

- The chest is the hospital's (the room across the corridor from the Thane's suite, `(cx+10, cy+12)` on the hall level), with 8 items. Nothing was built beside it and no tile around it changed: it is out of reach because no living dwarf is in its walker region.
- The second line's way round (T-518: two tiles north and two south of the stair's foot) comes into the hearth hall at its two west corners, `(cx+8, cy+4)` and `(cx+8, cy+8)`, and the stair's foot's solid corners beside them leave no diagonal past either. On this timeline the Thane's statue (T-816's builder whim, the first of `STATUE_CORNERS`) stood on `(cx+8, cy+4)` by day 114, and the cistern's well column (T-663, planned on day 2 under `(cx+8, cy+8)`) was channelled open on day 151; the cistern was never filled, so the well (passable once built) never stood over it. From day 151 a locked line left the hearth hall a place of its own.
- That did nothing while somebody stayed in the south half under each alert. The raid of day 320 came into the halls; by tick 387,320 all 21 living dwarves had fled into the hearth hall and everyone in the south half was dead. The script's shut-out rule (T-363) then read every dwarf as shut out of the halls (none in the region of the tile behind the line) and lifted the alert; its re-raise test (any dwarf at `z <= hallZ`) raised it again on the next watch, and the alert flipped every 20 ticks for days, the line locked at each daily check. The hospital's chest was out of every dwarf's reach from tick 387,320, and the checker caught it at 388,800.

Whether T-884 or T-887 moved the timeline onto it does not matter: a locked line split the halls on any timeline with a statue and an unbuilt well on those two corners.

## Decisions

- **Nothing that stops a walker goes on the corners where the way round comes into a hall** (script: `STATUE_CORNERS` in `three_years_builder_whims.ts`, `LANTERN_CORNERS` in `three_years_making_do.ts`). The statue goes in an east corner of the hearth hall only, the lantern in a west corner of the dining hall only (the dining hall's east corners are the way round's other two entries). A player who has built a way round so the halls stay one place does not stand a statue in it. With two statue corners, `whim_hall_tier`'s "another statue" finds a free corner at most twice; that cost is small and kept.
- **The cistern's well stays where T-663 plans it.** Moving it off the west corners would re-plan the cistern from day 2 on many maps (it is under a hearth hall corner on sixteen of the twenty). With the statue and lantern kept off the entries, an open well column cuts one entry of the hearth hall at most, and the other keeps it joined; a built well is passable.
- **The shut-out flip is left as it is** and filed as a follow-up ([T-899](../../work/T-899-shut-out-alert-flips.md)): with the halls one place, every dwarf is read as shut out only when all are in front of the line, and the flip then needs one of them at the stair's foot, the only tile in front of the line at `hallZ`.
- Spec: `testing-strategy.md` § The long scenarios (the second line: what is kept off the way round's corners; the lantern's corner). No game rule changed.

## Measurements

Base `t895-base` = master `6dd351b2`; change `2ca8cdab` (the final commit adds only this section).

| Run | What | Verdict |
|---|---|---|
| 47479117755, 47480574352 | probe, p4-2 at shift 0 on `2ca8cdab`'s parent (diagnosis) | the hospital's chest cut off from tick 387,320 with the 21 living in the hearth hall; finding at 388,800 |
| 47478835218 | base sweep (`6dd351b2`) | verdict pass; `sweep (p4-2, 0)` fails `container.no-work-tile (chest)` as on master |
| 47482224676 | change sweep, `base=47478835218` | verdict pass (pooled 20 / 7 / 0 / 1082 / 156, bounds none); every seed job passes, `sweep (p4-2, 0)` included (hash `ac020395acc4740f`, 41 deaths, wiped out in Year 3 with no invariant broken) |
| `sweep:compare` | paired | **pass**: 79 of 80 timelines moved; deaths -19.25 (-1.21 noises), living +19.5 (+0.54), rises 21 / falls 27 (-0.87); nothing at 1.5 noises |
| 47482231301 | defence_seeds | pass: 6.88 of 8 repel, 6.75 of 8 a soldier kills (mean over eight cadences) |
| 47482237640 | instrument | pass: pooled 13 / 8.5 / 9.63 / 151.25 / 9.13 / 0 / 0 / 0, bounds none |
| 47482244041 | CI | green, e2e: 47 passed |

The statue's corner moves nearly every timeline: a builder's whim for a statue is common and its first corner was the one that changed.
