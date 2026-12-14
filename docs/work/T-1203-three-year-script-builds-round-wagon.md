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
