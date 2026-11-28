# T-820 — `year_one`'s "no dwarf dies" rests on one timeline

**Source:** [T-815](../archive/tasks/T-815-balanced-spear-and-food.md) § Decisions made in the work · **Size:** M · **Needs:** — · **Status:** open

## Why

`year_one` (acceptance-tests.md; `test/scenarios/year_one.scenario.ts`) asserts that no dwarf dies in the first year, on one seed and one timeline. In T-815 the same Balanced loadout lost two dwarves (Frida Coalhelm and an immigrant, both of infection after badger bites, in a fortress with no hospital) when the wagon listed the iron spear second, and none when it listed it after the quiver or last. Each part of the change alone also lost none. The wagon's list order sets the items' ids and so the timeline, so the assertion holds or fails on luck that any loadout or content change can move.

## What to do

- Run `year_one` over several shifted timelines (as the instrument and the sweep do) and record how often a dwarf dies, and of what.
- Decide whether the guarantee is "no death" in every timeline (then find why an untreated badger bite kills: the scenario builds no hospital, and the medic's `clean_wound` and `diagnose` jobs blocked as `threatened`), or a bound over the pooled timelines.

## Done

- [ ] The shifted runs recorded, and the assertion either holds over them or is replaced by a pooled bound with the spec's year-one row updated.
