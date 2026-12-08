# T-904 — A blast opens the gate's ground and the lining stops walling under it

**Closed:** 2026-12-07, in 97dcd781.

**Source:** [T-893's work file](T-893-old-tunnel-shaft-reused.md), the six-year probe of `three-years-p4-1` at peril 4, breakers on, with `T893_WATCH` (run 47572154803, T-893's branch on master `04a781ae`) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` the raid of day 349 dug from the hollow north of the gate (open ground a level down) one tile into the soil and down: its stair at (3, −5, −1) stood beside the stairs of day 293's tunnel, filled at the top, and joined them to the outside for the rest of the raid. On tick 419,034 the raid's powder charge at the north gate door cleared the 3 × 3 × 3 cube over (0, −1, 0): the paved ground over the coal drifts off the shaft at (−1 … 1, −2 … 0, 0) opened (a construction with no wall under it opens, 03 § Blasting). Within the hour the soil lining's built walls at (1, −3, −1) and (2, −3, −1) came down to floors and the one at (3, −3, −1) to open air (as a ram's break leaves them: a floor of the wall beneath, open where a floor lies under it), which joined those old stairs to the drift. The sappers of days 396 and 485 then dug from the hollow one or two tiles into the old stairs, which were now the fortress's.

After the raid the lining walled the open tile again (T-893) but not the two floors: the drift tiles beside them lie under the opened ground and are open to the sky now, and the lining's search of dug tiles in front of the line stops at open-sky tiles (T-884), so the two floors are beside nothing it found.

## What to do

- Trace what took the three lining walls down on tick ~419,700 (the ram, a breaker, a collapse) with `T893_WATCH` and the parties' places.
- Have the script answer as a player would: lay the gate's ground again over the drifts after a blast (a built floor over the open tiles, as `keepGateGround` puts back the gate's stair), and have the lining look through open-sky dug tiles in front of the line, so the lining's walls beside them are walled again.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## What the trace found

- **What took the walls down: the blast's fire.** T-893's watch (run 47572154803): the raid's charge at the north gate door (tick 419,034) cleared the 3 × 3 × 3 cube standing on the gate's level, x −1 … 1, y −2 … 0, z 0 … 2. A blast lights every burnable tile in its shape and in the ring of 1 around it (03 § Blasting, discovery), and that ring reaches z −1, x −2 … 2, y −3 … 1. The lining walls at (1, −3, −1) and (2, −3, −1) are in the ring and came down to floors of what lay under them before tick 419,700; (3, −3, −1), outside the ring, came down later (by tick 420,000). That is how burnt wood leaves a wall: a wooden construction that burns out is removed as if deconstructed, with no item returned (05 § Burning). A wall is built of a block, a log, a bar or raw stone, and the script places the lining's walls with any material, so some of them are logs. No ram, collapse or breaker was involved. The base probe here shows the same thing: on day 323 the walls at (2, −3, −1), (0, −1, −1) and (−1, 0, −1), all in the ring, burnt down to floors, and (1, −3, −1), also in the ring, stood (stone). Follow-up: [the lining's walls are logs and burn](../../work/T-927-lining-walls-burn.md).
- **Why they were not walled again.** A construction with no wall under it opens in a blast. So the paved gate ground over the coal drifts at (−1 … 1, −2 … 0, 0) opened, and the drifts lay under the sky. The lining's search of dug tiles stops at an outdoor tile (T-884), so it never reached the walls beside those drifts. Nothing laid the ground again: the paving goes only on a floor, `keepGateGround` puts back the door tiles and the stair, and `keepGateWalls` puts back the gate's walls. On the base probe (below) the ground at (1, −2, 0), over the drift at (1, −2, −1), was opened by day 323's charge and stayed open for the rest of the six years, through six more charges at the same door.

## Decisions made in the work

- **The search goes on through tiles it found before.** The script remembers every dug tile the lining's search has found (`state.soilInside`), and the search passes a tile it found before even when that tile is now under the sky. It still stops at a tile under the sky that it never found: the hollow, or a strip opened to the hillside. Without this memory nothing tells a drift opened by a blast from the hollow a level down: both are outdoor floors one level under open ground.
- **The ground is laid again.** The lining also lays a built floor on the open tile over each found tile that is under the sky, at the gate's level or lower. This is done at the gate's priority (`KIT_FIRST`), as `keepGateGround` does. The gate's own walls, doors and stair are skipped because their own upkeep puts them back. A floor over open ground is a builder's ordinary work (14 § Constructions), and once it is built the tiles under it are no longer under the sky.
- **No rule changed.** The blast, its fire and the construction that opens are all as 03 and 05 say. The gap was the script's, so docs/process/testing-strategy.md describes the lining.

## Measurements

Six-year probe, `three-years-p4-1` at peril 4, breakers on (`T890_ECHO`, `T893_WATCH` on the gate's ground, the drifts under it and the lining's walls at y −3). Deaths / living at each year's end:

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
|---|---|---|---|---|---|---|---|
| 47957372916 | base `7a73cac9` | 1 / 13 | 5 / 30 | 7 / 61 | 10 / 69 | 8 / 75 | 5 / 77 |
| 47958360772 | change `e2ee821b` | 1 / 13 | 5 / 30 | 7 / 61 | 12 / 61 | 10 / 77 | 15 / 69 |

- Both runs have the same seven charges at the north gate door (days 323, 406, 456, 498, 553, 580 and 613/614). Neither run has a tunnel.
- On the base, the ground at (1, −2, 0) stays open from day 323 to the end. On the change, the lining floors it within two to seven days of each charge (days 325, 459, 555, 587 and 616). After day 580's two-keg charge, which cleared 75 tiles, it floors four tiles. On both runs the lining's walls beside the drifts stood at the end.
- The timelines part on day 325, with the first floor. The change's extra deaths do not come from the gate's ground or the lining:
  - day 357 is an ambush sprung on dwarves on the surface (8 dead against the base's 2);
  - day 456 is a raid in which dwarves were caught outdoors at the water, with drink at 39 for 73 dwarves (8 dead against 4);
  - day 613 on the base was a misfire with no deaths, where the change's charge on day 614 went off (4 dead);
  - day 671 is a raid the change's probe ends in (7 dead), where the base's day-670 raid was repelled.
  None of these raids came in under the gate's ground or past the lining.
- Gates (the owner's process of 2026-12-08 for a script fix that changes no rule): the unit test `test/unit/t904-lining-under-blast.test.ts` fails without the change and passes with it. Lint and typecheck pass. CI (47958354802) passed, e2e 47 passed. Sweep and defence are batched on master; the runs queued here were cancelled by the orchestrator.
