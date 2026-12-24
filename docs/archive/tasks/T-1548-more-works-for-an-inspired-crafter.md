# T-1548 — An inspired crafter only ever thinks of a bone or an obsidian blade

**Closed:** 2026-12-24.

**Source:** [T-1529's measurements](../../../reports/audits/2026-12-24-artifact-measurements.md) · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In every measured hall the first master of level 12 was a crafter, and mostly the only one, since trade crafts teach the skill. The row `inspired_crafting` ([artifacts.md](../../03-content/artifacts.md)) knows two types, a dagger and a short sword, and two materials, obsidian and bone. Since obsidian is asked for only where it lies in the hall, nearly every idea of such a hall is a bone knife, year after year. A bone blade is a poor weapon even with good traits, and the lack of bones is what makes most yeses lapse.

## What to do

Give the row more to draw from what the craftsdwarf's workshop makes already, first the wicker buckler of reed (`weave_wicker_shield`), which can carry any shield trait. Look for one or two more, with their recipes, so that a crafter's ideas are for a guard as well as for a fighter.

## Done when

A crafter's ideas over 300 seasons are of at least four types, and the share of yeses that are made does not fall below T-1529's.

## Decision

- The workshop already made only one more thing that can be an artifact: the wicker buckler of reed. It is in the row.
- The fourth is a spear with a knapped head, which it did not make: `knap_spear_obsidian` and `knap_spear_bone`, a stone or a bone pile and a log, learned with the other knapping. They are ordinary recipes too, so a hall without metal can arm spears at 0.70 and 0.50 of the blade's damage.
- Trait strengths and how often ideas come are untouched.

## Measured

`test/perf/t1529_years_probe.test.ts`, eight years, the same ten seeds before (runs 51597154572, 51597158793, 51597162405, 51597166071) and after (51635551612, 51635555337, 51635558709, 51635562329):

| | Ideas | Of which | Made, of the yeses that ended |
|---|---|---|---|
| Before | 56 | 33 short swords, 23 daggers, all of bone | 31 of 36 |
| After | 53 | 15 bone short swords, 15 bone spears, 14 reed bucklers, 9 bone daggers | 34 of 39 |

Of the bucklers that ended, 9 of 10 were made; of the spears, 12 of 12. Three yeses lapsed unmade in each, all for want of a heart or bones; the rest lost their maker.
