# T-820 — `year_one`'s "no dwarf dies" rests on one timeline

**Closed:** 2026-12-02, in 1e7529f9, 2d74b279, 6333ec43, d8c408de, 604cdf93.

**Source:** [T-815](T-815-balanced-spear-and-food.md) § Decisions made in the work · **Size:** M · **Needs:** — · **Status:** open

## Why

`year_one` (acceptance-tests.md; `test/scenarios/year_one.scenario.ts`) asserts that no dwarf dies in the first year, on one seed and one timeline. In T-815 the same Balanced loadout lost two dwarves (Frida Coalhelm and an immigrant, both of infection after badger bites, in a fortress with no hospital) when the wagon listed the iron spear second, and none when it listed it after the quiver or last. Each part of the change alone also lost none. The wagon's list order sets the items' ids and so the timeline, so the assertion holds or fails on luck that any loadout or content change can move.

## What to do

- Run `year_one` over several shifted timelines (as the instrument and the sweep do) and record how often a dwarf dies, and of what.
- Decide whether the guarantee is "no death" in every timeline (then find why an untreated badger bite kills: the scenario builds no hospital, and the medic's `clean_wound` and `diagnose` jobs blocked as `threatened`), or a bound over the pooled timelines.

## Decisions made in the work

- **The owner's decision (2026-12-01):** first find why an untreated badger bite kills in year one; fix it if a medic cannot tend a wound for a game reason; then replace the one-timeline "no dwarf dies" with a pooled bound over shifted timelines, keeping a single-timeline smoke check of what is robust.
- **Why the bite killed: a game bug, not the `threatened` block.** Traced on T-857/T-858's branch (`47c84c02`), where Asgeir Emberward died on day 41. A badger gave him five light cuts on day 35.6; the `clean_wound` and `diagnose` jobs blocked `threatened` for about 100 ticks and unblocked as the badger moved off. The cuts clotted within `CLOT_TICKS`, so he was discharged at 35.84, after one `clean_wound` (it cleans one wound a job). The health producer made cleaning only for admitted patients (and for a dwarf with light burns wanting dressing), so the other four cuts got none, were rolled for infection daily, took it on days 37 and 38 (readmitting him), and the second infection killed him on day 41, half a day before its cure. Fixed: a dwarf not admitted with a wound that needs cleaning is visited with the patients and has its treatments made where it is (17 § Patients and hospitals, § Infection; `outpatients` in `src/systems/health/producer.ts`). The same timeline then loses nobody.
- **The pooled check.** `playYearOne(registry, shift)` plays the script `shift` ticks after the embark; every rule-based row stays asserted on each timeline, plus no hunger or thirst death and a hall past seven. measure.yml's `year_one` suite plays shifts 0 to 750 by 50 (16 timelines, four to a job) and the verdict bounds the mean dwarf deaths at 0.5 a timeline and any one cause at 0.25. Base `948b1135` (run 46709354794): 1 death in 16 (infection, badger), 16 distinct hashes; the bounds' noise is in `test/perf/year_one_constants.ts` and testing-strategy.md § The long scenarios. Shifts 50 apart, not 0 to 7, as the sweep found nearby small shifts can share a timeline.
- **The bootstrap's "no dwarf death" goes too**: a badger can come before day 20 as after, so it is pooled with the year. `year_one_seeds` (the 20-day calibration tool on five seeds) keeps its own.
- **No food-stock assertion** in the smoke check: the year ends in winter with the stores nearly empty on some timelines (0 plant food, 0 drink at shift 0 with the fix) and no hunger death, so a stock floor is not robust; "no hunger or thirst death" is the robust form.

## Done

- [x] The shifted runs recorded, and the assertion either holds over them or is replaced by a pooled bound with the spec's year-one row updated.
