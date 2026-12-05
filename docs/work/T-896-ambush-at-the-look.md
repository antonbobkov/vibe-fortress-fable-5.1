# T-896 — an ambush springs during the watch's look and walks into the halls

**Source:** [T-890's work file](../archive/tasks/T-890-p4-4-seven-bedrooms.md), its paired sweep · **Size:** M · **Needs:** — · **Status:** open

## Why

T-890's one large mover, `three-years-p4-4` at shift 50 (deaths 31 → 49 over the run; its timeline parts from the base on day 117, when the stone beds begin): a raid's alert rose on day 285 (t340820). At t341380 the script began its look (the gate's and the second line's doors set open with the alert up while the watchmen take their posts, T-653). At t341500 an ambush (party 83887885) sprang on the watchmen at the gate, killed a soldier on duty there, and then went below: 24 dwarves died in the halls and on the stair by t342200, nearly all `sprung: below` (the sweep job's `three_years_ambush_death` lines). On the base timeline the same raid's look found nothing and the alert came down at t341700.

The look opens every door between the gate and the halls; an ambush that springs on the watch then has an open way down, and the script answers it only as a sprung ambush (shelter, the squad stood down) while the doors it opened for the look may still stand open.

## What to do

- Replay the seed-shift (T-890's change, run 47421921807, or its probe `test/perf/t890_bedrooms_probe.test.ts` at shift 50 with the stone beds) to t341500 and see which doors stood open when the ambush sprang and how long, and where the squad and the civilians were.
- If the look's open doors let the ambush in, have the script lock them the moment anything springs on the watch, as a player would; judge by a paired sweep. Coordinate with the six-year peril-4 death trace, which may already cover it.

## A second source: T-892's movers

From [T-892's work file](../archive/tasks/T-892-line-unlocked-with-raid-at-foot.md), its paired sweep (change 47429887792 against base 47429855813) and its six-year probe of `three-years-p4-5` at peril 4 (run 47429892292 at `49818c1a`), merged here at the merge.

With T-892 a second line locked outright under a raid stays shut to the all-clear. On the three-year sweep's movers the dwarves it holds in go without food and drink (what they need lies in front of the line), and at the script's look before the all-clear (T-653) the gate and the line open and they go up to the surface together, critical hunger and thirst first. An ambush that springs then meets a crowd:

- `three-years-p4-1` shift 50, day 263: 10 dwarves on the surface when the ambush sprang (5 in the base, whose line had opened on its grace and let them out earlier); 21 dead on days 263 and 264 against 17.
- `three-years-p4-3` shift 150, days 253 to 255: 12 dead against 7. `three-years-p4-3` shift 50, days 285 and 332: 4 more.
- `three-years-p4-5` at peril 4 (six-year probe), now alive into Year 5: an ambush on day 509 (5 dead), then 10 bled out in the halls and the level below on days 516 and 517 under a raid's alert, and its last 13 in Year 6 (days 583 to 643), wiping it out.

What that source asks:

- Trace `p4-1` shift 50 day 263 and `p4-5` days 509 and 516 with the six-year probe's trace flags (`T890_ECHO`, `T890_HOSTILES`, `T890_DUMPTICKS`, the line's doors): where the food and drink the shut-in dwarves go for lies, who is out when the ambush springs, and how the day-516 dead were wounded in the halls.
- Have the script answer as a player would: food and drink kept behind the second line for a long alert, and the look before the all-clear made with the line kept shut until the look is over; or find a rule that sends a crowd out under an alert.
- Measure with a paired sweep and the six-year probe at peril 4.

See also [T-897](T-897-ambush-in-the-halls-year-six.md), an ambush that sprang in the halls in Year 6.
