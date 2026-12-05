# T-896 — an ambush springs during the watch's look and walks into the halls

**Source:** [T-890's work file](../archive/tasks/T-890-p4-4-seven-bedrooms.md), its paired sweep · **Size:** M · **Needs:** — · **Status:** open

## Why

T-890's one large mover, `three-years-p4-4` at shift 50 (deaths 31 → 49 over the run; its timeline parts from the base on day 117, when the stone beds begin): a raid's alert rose on day 285 (t340820). At t341380 the script began its look (the gate's and the second line's doors set open with the alert up while the watchmen take their posts, T-653). At t341500 an ambush (party 83887885) sprang on the watchmen at the gate, killed a soldier on duty there, and then went below: 24 dwarves died in the halls and on the stair by t342200, nearly all `sprung: below` (the sweep job's `three_years_ambush_death` lines). On the base timeline the same raid's look found nothing and the alert came down at t341700.

The look opens every door between the gate and the halls; an ambush that springs on the watch then has an open way down, and the script answers it only as a sprung ambush (shelter, the squad stood down) while the doors it opened for the look may still stand open.

## What to do

- Replay the seed-shift (T-890's change, run 47421921807, or its probe `test/perf/t890_bedrooms_probe.test.ts` at shift 50 with the stone beds) to t341500 and see which doors stood open when the ambush sprang and how long, and where the squad and the civilians were.
- If the look's open doors let the ambush in, have the script lock them the moment anything springs on the watch, as a player would; judge by a paired sweep. Coordinate with the six-year peril-4 death trace, which may already cover it.
