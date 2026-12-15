# T-1227 — Four Benches, step 4: new fortresses start with studies, and six new migrant professions

**Closed:** 2026-12-15, in a6bf9245.

**Source:** [T-1225-four-benches-core](T-1225-four-benches-core.md) (its Decision); the Four Benches design, steps 4 and the scenario `st_sites` · **Size:** L · **Status:** open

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

## Decision

- **Who studies.** A new game begins the study state at its arrival when `STUDIES_AT_EMBARK` is on (the app's new game passes the headless option `studies`), not on every `Embarked`: a scenario world, a unit test's world and the world-hashes golden still know everything, as 12 § Studies says. The three-year fortress (`threeYearsWorld`) stands for a new game and follows the switch; `DEEPHOLM_STUDIES=1` or `0` forces it for a measurement.
- **The script's player** (`test/scenarios/script-studies.ts`, through `command`): a workshop or recipe the script asks for and the hall has not worked out has its study ordered first in a built host's list (a global order while none stands); a refused recipe order is given again once its study is done.
- **The six professions and the splints move change play with the switch off**: every wave is drawn from 18 professions, so the long runs' timelines move from their first wave (day 29). Bone splints and crutches at the mason's change no script's play.
- **st_sites** reaches all 18 workshops on every embark biome and the Glasslands with the Balanced party (it brings flax thread, cloth, leather and meals), so no trial or supply was changed.
- **The test build's `flat-test` start knows everything**, as a scenario world does: only a new game on a generated site studies. The e2e tests and the UI unit tests that open `flat-test` play as before with the switch on.
- **The switch flip** is the branch's last commit, kept separate, to merge after T-1226 (the build menu and workshop panel). Its re-pins: the tests that replay one piece of the three-year script and place workshops themselves build the fortress with `threeYearsWorldKnowingAll` (t588, t602, t604, t620, t642, t816, t817, t855, t910, t914). With it, CI is green but for the tutorial e2e (`test/e2e/tutorial.spec.ts`, step 7): the tutorial's "a workshop from the Build list" takes the list's first workshop, which a new game has not worked out. That waits on T-1226's build menu (unknown workshops greyed): at the rebase after T-1226, the tutorial (its text or the e2e's pick) should take a known workshop.

## Progress

Measured on GitHub (`test/perf/t1227_studies_probe.test.ts`, three years, [data](../../../reports/data/2026-12-15-t1227-studies-three-years.json)), studies on against off:

| Seed | Living / deaths on | off | Idle % on / off | Work % on / off |
|---|---|---|---|---|
| three-years-p0-3 | 80 / 0 | 80 / 0 | 4.4 / 4.5 | 52.8 / 52.8 |
| three-years-p0-1 | 76 / 1 | 75 / 0 | 3.5 / 3.6 | 53.9 / 54.6 |
| three-years-p2-3 | 80 / 1 | 80 / 8 | 5.0 / 3.3 | 47.2 / 44.3 |

Day each workshop opened (p0-3 / p0-1 / p2-3; b brought, s studied): craftsdwarf b1/b1/b1 and jeweler b1/b1/b1 (the founders' crafting and gem cutting at 5); wood furnace s33/s35/s20; smelter s39/s39/s44; butcher b57/b169/b85; kennel b141/b29/s88; mechanic's b113/b57/b29; forge b113/b113/b29; kiln b113/b85/s118; loom b113/s127/b85; leatherworks b113/b197/b57; clothier s116/s117/s122. Never asked for by the script: the laboratory, bowyer, farmer's workshop, runeforge, smokehouse and tannery. Recipe studies done: 8 to 11 a fortress (the first, Fittings, on days 8 to 21; steel on days 241 to 250). Trials used 9 to 10 ore, 12 to 13 logs, 15 to 41 bars and 30 to 50 drinks, by 18 to 27 dwarves.
