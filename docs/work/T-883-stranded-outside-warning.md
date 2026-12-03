# T-883 — Dwarves stranded outside the gate under a warning

**Source:** [T-873's work file](../archive/tasks/T-873-breakers-p4-six-year-cost.md), the six-year probe's traces of `three-years-p4-4` (run 47092819711, master `d99ec031`) and T-827's `three-years-p4-1` (run 47054295008), and T-873's rejected change (sweep 47117698924 against 47084972893) · **Size:** M · **Needs:** — · **Status:** open

## Why

At peril 4 most of a looting raid's dead were outside the gate when it came, a day after its warning. On `three-years-p4-4` (day 272) the alert of an ambush came down after the script's look, and the next raid's warning raised it again 60 ticks later with eleven dwarves outside: the ambush's wounded lying by the gate, their medics, and dwarves asleep on the open ground with thirst at 100. The gate's `lock_on_alert` doors locked on the alert's grace with them outside, they stood there a day, and the raid killed nine of them. T-827's `p4-1` siege of Year 6 found a dozen outside the same way, after an ambush the day before.

T-873 tried the obvious answer and took it back: the script held the gate open while a warning stood, no party was seen and a dwarf was outside. The paired sweep was a cost (+22.75 deaths, 2.07 noises; −39.75 living, 2.09 noises). The dwarves outside often never came in (asleep, in treatment, at a need), so the gate stood open all day, and when the party came the doors, set back to `lock_on_alert`, waited a grace more on the dwarves still outside; on `three-years-p4-5` at shift 150 the raid of day 254 walked into the gatehouse (22 dead against 9).

## What to do

- Trace who is outside at a warning's alert and why they do not come in: wounded under treatment where they fell, dwarves asleep outdoors (does rest outrank the retreat?), dwarves at a need. Check 10's and 17's rules against 19 § Hearth alert retreat.
- Fix what is wrong: a rule if a dwarf who can walk ignores the alert (or a patient is never carried in), the script if a player would do otherwise (bring the wounded in before lowering an ambush's alert; when a party is seen, lock the gate at once rather than on a fresh grace).
- Measure with a paired sweep, the six-year probe at peril 4 and the defence check.
