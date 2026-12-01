# T-855 — The gate gallery's builders meet the ambushes, and two stuck jobs on `three-years-p2-3`

**Source:** T-835 (§ Measurements in [T-835](../archive/tasks/T-835-siege-wipes-the-script.md)) · **Size:** M (a trace, then a script change) · **Needs:** — · **Status:** open

## Why

T-835's script, paired against master `3417fc30` (runs 46422900343 and 46513048691), raised peril 2's deaths by 18.5 a sweep (± 7.87), all in ambushes met at the gate: their toll went from 127 dead in 90 ambushes to 161 in 87, the civilians from 75 to 102. The rise begins in days 168 to 196, when the marksdwarves' squad forms and the gallery goes up beside the gate, so the likeliest cause is the dwarves building and hauling for it (walls, slits, candle stands, their stone) outdoors by the gate where ambushes spring. It was not traced tile by tile.

Two seed-shifts of the same sweep fail T-176's invariants: `three-years-p2-3` at shift 0 (a `plant` job blocked unreachable for 1,700 ticks, at 9,32,31) and at shift 150 (a `bury` job, from tick 279600). The first is on the cave farm's level far from the gate; the second appeared in two rounds of T-835's sweeps at the same tick.

## What to do

- Trace the ambush deaths of a peril-2 seed (deaths by tile, and who was outdoors and why), with the gallery's build days beside them. If the builders are the deaths, build the gallery in fewer trips (blocks hauled first, inside the gate), under the watch's war dogs, or only while the watch has looked (T-653).
- Trace the two stuck jobs (what closed the way: the gallery's ground, a lining wall, the second line's corner) and answer them.
- Sweep paired with its base.
