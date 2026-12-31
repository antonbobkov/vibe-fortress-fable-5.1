# T-1887 — One shut door holds the Deep

**Source:** [play-test 67](../../reports/audits/2026-12-30-playtest-67.md), finding 1 · **Kind:** balance · **Severity:** medium · **Size:** S · **Needs:** the owner's word and a sweep · **Status:** open

Winter 4 of Year 4, the second level of the Deep: two hollow stalkers and three hollow crawlers came up in the third cavern. They stood for more than nine hours below the first shut door on their way and did nothing to it. They are said to break doors.

The reason: `stepHollowBorn` (`src/systems/threats/deep.ts`) lets one of them break a locked door only when it already stands beside it, and it walks straight for a dwarf. With the door locked there is no way to that dwarf, so the walk is refused and it never comes to the door.

**Proposal:** when no way is open, it walks to the shut door nearest its goal and breaks that. The mindless parties and the risen dead do this already (`beforeShutDoor`, `src/systems/threats/way.ts`). A stone door would hold them for some hours, a wooden one for fewer: a clock, and a reason to have soldiers there.

**Why it is not simply mended:** it makes the Deep more dangerous for every hall that lives below a door. The first meeting without a door already cost this hall eight dwarves.

**Check:** a test with a hollow stalker, a locked door and a dwarf behind it; a paired sweep. In play: `out/t-playtest-67-saves/s02-wi4-the-deep-level2`.

## Decision

By the orchestrator, 2026-12-30: mend it, but fairly. If it costs much more than one more dwarf a hall, weaken it (slower, or only the stronger kinds break) and measure again.

## Progress

Branch `t-deep-doors`.

- The rule is in `src/systems/threats/hollow-doors.ts`, called by `stepHollowBorn`; the spec is 18 § The Deep, *Behind a shut door*. The search is the great beasts' `wayIn`, moved to `way.ts`: `beforeShutDoor` does not go through a locked door.
- **Weakened after measuring: only the Hollow Maw and the wyrm break doors.** The first rule let the hollow stalkers break them (14's times: a day at wood, two at stone, four at metal, half for two). In the halls where a door was met and nobody acted it cost far more than one dwarf (table below), and one hall fell. Half the speed cost the same, later. The crawlers kept out of the broken door cost the same.
- **What that leaves of the fault.** The Deep now comes to the door, and the hall is told that it holds them. But the first two levels are held for good by one shut door, and the Maw and the wyrm use no stairs, so in the measured halls neither ever came to a door. To have the stalkers break doors, give `hollow_stalker` its `breaksDoors` again (`src/content/creatures.json`, flag `D` in `creatures.md`).
- A hatch, a wall and rock hold them, as they hold every breaker without a ram.
- The hall is told once a door (`HollowAtDoor`), and the Threats panel has the line or the clock.
- Test: `test/unit/threats/t1887-the-deep-behind-a-shut-door.test.ts`.
- Measuring: `test/perf/t1887_deep_doors_probe.test.ts`, on the branch `t-deep-doors-measure`, which holds 29 saved halls (not for master). Runs 52891536086 (all 29 halls), 52895436588 (half speed, Maw only) and 52898795261 (crawlers kept out).

Dead more than without the rule, five moments of one hall (Goldstair), three plays each, eight days, the second and the fourth level of the Deep forced; intervals over the five moments:

| Rule | Nobody acts, level 2 | Nobody acts, level 4 | Squads sent, level 2 | Squads sent, level 4 |
|---|---|---|---|---|
| stalkers break | +12.3 [-6.9, 38.6] | +16.1 [2.5, 39.7] | -2.9 [-8.8, 1.3] | -0.7 [-2.8, 1.6] |
| at half speed | +14.1 [0.4, 37.0] | +15.9 [3.1, 39.7] | -2.7 [-8.0, 1.3] | -0.1 [-1.4, 1.6] |
| crawlers stay out | +12.7 [-2.9, 37.1] | +11.5 [-0.3, 31.9] | -2.7 [-8.6, 1.7] | -0.8 [-3.2, 1.4] |
| Maw only | not played | +0.3 [-2.6, 3.7] | not played | the same: no alert |

The rule as it is now, six plays each (run 52900522209): -2.0 [-5.2, -0.3] at level 2 and -0.7 [-1.9, 0.2] at level 4. In all 66 plays with it the hall was told that the door holds them, and no door was struck.

The long halls (run 52900549102, twelve halls, nine years): not one of them wakes the Deep. Eleven end on the world hash of the base (run 52756220690); the twelfth, p4-2, ends on the hash of the commit this branch started from, played beside it (run 52910408596).
