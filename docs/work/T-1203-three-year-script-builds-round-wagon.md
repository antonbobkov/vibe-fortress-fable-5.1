# T-1203 — The three-year script and the defence seeds still lay out their fortress at the old edge wagon site

**Source:** [T-1191](../archive/tasks/T-1191-wagon-site-near-centre.md) (sweep 49237588421, defence_seeds 49237602343) · **Size:** M · **Needs:** none · **Status:** open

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
