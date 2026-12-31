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
- Times are 14's: one stalker a day at wood, two at stone, four at metal; two together half of it. Crawlers break nothing. A hatch, a wall and rock hold them, as they hold every breaker without a ram.
- The hall is told once a door (`HollowAtDoor`), and the Threats panel has the clock.
- Test: `test/unit/threats/t1887-the-deep-behind-a-shut-door.test.ts` (nine of thirteen fail without the look).
- Measuring: `test/perf/t1887_deep_doors_probe.test.ts`, on the branch `t-deep-doors-measure`, which holds 29 saved halls (not for master). The first run is 52891536086.
