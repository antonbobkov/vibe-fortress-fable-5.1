# T-1203 — The three-year script and the defence seeds still lay out their fortress at the old edge wagon site

**Closed:** 2026-12-14, in 4df17e86.

**Source:** [T-1191](T-1191-wagon-site-near-centre.md) (sweep 49237588421, defence_seeds 49237602343) · **Size:** M · **Needs:** none · **Status:** open

## Why

T-1191 moved the wagon to the clear patch nearest the map's centre. The three-year script (the balance sweep's and `defence_seeds`' scripted player) kept the new wagon but still digs and builds its fortress at the old edge site, about 20 tiles away. Against the base, its paired sweep passed, but:

- first-year wealth fell 7.5% (26,167 → 24,207 marks per timeline);
- in `defence_seeds`, dwarves killed by raids rose from 4 to 13 over 64 raids, and dwarf deaths from 2.14 to 3.02 per seed.

The likely cause, not yet traced: founders haul the wagon's goods 20 tiles across open ground to an edge fortress, and haulers are caught in the open when raids come. A real player builds round the wagon, so the sweep may now measure a fortress no player would build.

## What to do

Make the script lay out its fortress round the wagon's site, as a player would (the old edge helper `src/systems/embark/edge-site.ts` stays only for the fixtures that need it). Then run the paired sweep and `defence_seeds` against T-1191's runs and against the pre-T-1191 base 49162967338 / 49162969620. Trace at least two of the raid deaths. If wealth and raid deaths come back near the old base, record that the T-1191 rises were the script's; if not, find what in the centre wagon costs dwarves and file it.

## Tests

The script's own tests; the paired sweep and `defence_seeds` runs, recorded here.

## Progress (branch t1203-script-wagon)

- Script: `fortressGate` (test/scenarios/three_years_fortress.ts) picks the gate stair round the wagon: wanted `GATE_FROM_WAGON` (8 east, 5 north) of the wagon, so the wagon stands by the surface stockpile's south side; kept within `GATE_COLUMNS` 22–35 and `GATE_ROWS` 8–20 (five of the eight bedroom pairs fit south of the halls, seven by the edge) where a site there will do; any surface level, a level from the wagon's counting `GATE_LEVEL_TILES` (4) tiles (a hilltop wagon has its fortress on the ground beside the hill); the wagon off the plan's surface rectangles; `GATE_PILE_TILES` (16) of the stockpile's 8×6 at the gate's level. The caravan road is a strip from the north edge (`ROAD_WEST`/`ROAD_EAST` of cx) rather than every column of the rows above the plan, which round the wagon would have felled twice the trees. The old rule stays as `edgeFortressGate` for the unit tests pinned on an edge layout (t663, t694, t916, t1089).
- Probe `test/perf/t1203_wagon_plan_probe.test.ts` (setup on the sweep's 20 seeds and defence_seeds' 8; maps in `out/t1203/`): the wagon's nearest stockpile tile 1–11 tiles from the wagon (defence seeds 1–4), rooms 12–18 plans, every surface stockpile 18–42 tiles.
- Bases: master 98329ea2 sweep 49286419312 (paired with the pre-T-1191 base 49162967338: pass, deaths −0.25, living −20.75; year-one wealth 26,167 → 24,451 marks a timeline), defence_seeds 49286429187.
- Sweep 49296077395 (`9bd2ffe4`) against master 49286419312, with `p4-5` at shift 150 re-played on the guard below (49316484142), paired verdict pass over 80: deaths −11.75 a sweep (−0.71 noises), living +4.5 (+0.12); rises in 25 seed-shifts, falls in 27; peril 2 +8 (1.07 noises), peril 4 −19.5. Against the pre-T-1191 base 49162967338: pass, deaths −12 (−0.94 noises), living −16.25. **Year-one wealth comes back**: 26,167 (pre-T-1191) → 24,451 (master) → 26,143 marks a timeline; year 3 91,232 → 88,207 → 92,049. Raids 984 → 975 → 977; looted 412 → 446 → 446. Two seed-shifts of the sweep failed: `p4-5` at 150 stopped on day 334 on an `EditWorkOrder` of a craftsdwarf order that was gone (a latent script fault, now guarded in `three_years_economy.ts`; re-played: 13 deaths, 59 living); `p4-6` at 150 missed the witness "gate doors built", its north door gone on day 334 with no breaker seen (figures count; gate journal 49316490086; filed as T-NEW `gate-door-lost-at-end-witness`).
- defence_seeds 49296083719 (`9bd2ffe4`), against master 49286429187 and the pre-T-1191 base 49162969620: dwarf deaths 2.14 → 3.16 → 2.12 a seed and living 39.8 → 36.6 → 39.2 come back; raids turned back 6.88 → 6.88 → 5.88 of 8 (rule ≥ 5), a soldier killed 7.00 → 7.25 → 6.50 (rule ≥ 4). **Dwarves killed by raids do not come back**: 4 → 13 → 19 over the 64 raids; 14 of the 19 on `defence-year-6` (master 2 there), 5 on the other seven seeds (master 11).
- Raid deaths traced on the branch (t915 probe): `defence-year-6` at cadence 25 (49325013202, follows 49333998623, 49334005040): the hearth alert of day 118 for the raid of day 119 locks the gate on dwarves outdoors (hauling to the depot and to a surface stockpile south of the wagon, drinking at the surface drink stockpile, chopping); from then they cannot reach the dwarves inside, and when the Gloam come they flee to the map's west and north edges and are cut down there: (46, 2), (13, 24), (0, 17), (3, 14), (1, 0). At cadence 55 (49325019042) two planters and a drinker were killed by the wagon and the gate. The same kind as master's traced deaths: what costs dwarves in raids is the dwarves the alert shuts out, not the wagon's distance; filed as T-NEW `defence-shut-out-at-alert`.
- Raid deaths traced on master (the edge plan with the centre wagon; t915 probe): `defence-year-3` at cadence 40 (49297891868), the Gloam raid of day 121: two dwarves cut down outdoors at the north edge, (32, 0) and (5, 0), one hauling to the depot and one at a craft outdoors when the raid came, a third hauling to a stockpile (a turn's haul) wounded and bled out below; the ambush of day 64 killed four depot haulers and crafters out on open ground. `defence-year-4` at cadence 25 (49297905075): the raid of day 127 killed a dwarf out for a need at (8, 24); the bandits of day 197 three choppers and crafters at (4, 22), (13, 0), (9, 8). Every raid death was of a dwarf out on the open ground about the edge plan, between it and the centre.
- Gates: CI 49336973702 green on `977ba23e` (origin/master `394b8a28` merged in; render-only, the sim unchanged), e2e 60 passed. Closed: the script builds round the wagon and first-year wealth is back; the raid-death rise is not the wagon's distance and goes to T-NEW `defence-shut-out-at-alert`.
