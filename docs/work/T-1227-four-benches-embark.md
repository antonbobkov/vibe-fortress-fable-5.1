# T-1227 — Four Benches, step 4: new fortresses start with studies, and six new migrant professions

**Source:** [T-1225-four-benches-core](../archive/tasks/T-1225-four-benches-core.md) (its Decision); the Four Benches design, steps 4 and the scenario `st_sites` · **Size:** L · **Status:** open

## Why

Studies are built and tested but stay off: `STUDIES_AT_EMBARK` in `src/systems/workshops/constants.ts` is `false`, so only a scenario or test that asks for them has them. The design's step 4 turns them on for new fortresses. It also adds six migrant professions, so that the crafts that bring workshops arrive in waves.

## What to do

- **Turn on `STUDIES_AT_EMBARK`** (12's tuning table says "off"). A testing fortress stays all-known (02 § Testing mode). Saves from before stay all-known, since they have no study state.
- **Add six migrant professions** to 21's wave table, as the design lists them. They should bring the crafts that bring workshops at level 5 to a fortress that did not embark with them.
- **Move bone splints and crutches** from the craftsdwarf's to the mason's, as the design asks, so a fortress can splint before it works out the craftsdwarf's. This moves the T-583 making-do perf test and the T-549 substitutes unit expectations; record them as `Expectations changed:`.
- **Add `st_sites`:** every embark site (the Glasslands, tundra and desert included) can reach every workshop through studies, from its own stone, wood and supplies. Where a site cannot, adjust a trial or a supply.
- **Re-measure the three-year fortress** with studies on. Its script must order studies, so that run is part of this task. World hashes, the pinned year runs and the goldens built on new fortresses will move, so re-pin them on purpose with the measured run.

## Tests

`st_sites`. The three-year run measured with studies on, against its run with studies off. The embark presets' brought workshops (`st_brought_at_embark`) with the switch on.
