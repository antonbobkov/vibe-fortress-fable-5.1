# T-855 — The gate gallery's builders meet the ambushes, and two stuck jobs on `three-years-p2-3`

**Closed:** 2026-12-01, in c3b22cf3, 99c81e88, f3a54306.

**Source:** T-835 (§ Measurements in [T-835](T-835-siege-wipes-the-script.md)) · **Size:** M (a trace, then a script change) · **Needs:** — · **Status:** open

## Why

T-835's script, paired against master `3417fc30` (runs 46422900343 and 46513048691), raised peril 2's deaths by 18.5 a sweep (± 7.87), all in ambushes met at the gate: their toll went from 127 dead in 90 ambushes to 161 in 87, the civilians from 75 to 102. The rise begins in days 168 to 196, when the marksdwarves' squad forms and the gallery goes up beside the gate, so the likeliest cause is the dwarves building and hauling for it (walls, slits, candle stands, their stone) outdoors by the gate where ambushes spring. It was not traced tile by tile.

Two seed-shifts of the same sweep fail T-176's invariants: `three-years-p2-3` at shift 0 (a `plant` job blocked unreachable for 1,700 ticks, at 9,32,31) and at shift 150 (a `bury` job, from tick 279600). The first is on the cave farm's level far from the gate; the second appeared in two rounds of T-835's sweeps at the same tick.

## What to do

- Trace the ambush deaths of a peril-2 seed (deaths by tile, and who was outdoors and why), with the gallery's build days beside them. If the builders are the deaths, build the gallery in fewer trips (blocks hauled first, inside the gate), under the watch's war dogs, or only while the watch has looked (T-653).
- Trace the two stuck jobs (what closed the way: the gallery's ground, a lining wall, the second line's corner) and answer them.
- Sweep paired with its base.

## Trace (2026-12-01)

The sweep's journal now notes, for every sprung ambush, each dwarf on the surface with its tile (from the gate) and its job or need (`three_years_ambush_out`), and each dwarf that dies while it is on the map, where, and what it was doing when it sprang (`three_years_ambush_death`); a job that T-176's invariants find stuck is traced once (`[stuck_job]`: its last events, its anchor and stand tiles with their ground, buildings, zones, fluid and labels, and its workers). It reads the game and changes nothing: the traced sweep (run 46569802024, `f3a54306`) paired with T-835's own (run 46513048691) moves none of peril 2's 28 timelines (7 of peril 4's move, by T-852's ram, merged after T-835's sweep). `test/perf/t855_probe.test.ts` (`T855_PROBE=1`) plays one seed-shift for some days with the gallery's room and the squads watched. Local runs (Node 24) do not keep the sweep's timelines (Node 22 on Actions) past a few dozen days, so they were used only where the event did not depend on it.

### The ambush deaths

- **Not the gallery's builders.** Of 157 dwarves who died in peril 2's 84 traced ambushes met at the gate, one was building a candle stand and one a forge. The dead were dwarves caught in the open on their way in (`flee`, 33), drinking at the brook (15), at the farm plots and the workshops outdoors, and dwarves not on the surface's level when it sprang (70): on the lower ground beside the hill, where the census's "outdoors" does not count them, and soldiers.
- **The gallery's ambushes.** After day 168, on the three maps where a gallery stands (`p2-1`, `p2-3`, `p2-5`), an ambush met at the gate killed 3.3 dwarves once the gallery was closed (19 ambushes, 63 dead, 18 of them soldiers), where on the same maps before T-835 it killed 2.5 (24 ambushes, 59 dead). With the gallery manned the ambushes were shorter (0.7 days against 1.5) and lost more of their own (2.5 against 1.4): the marksdwarves at the slits shot them, and three marksdwarves were killed at the post itself. On the four maps with no site the toll per ambush rose less (1.2 to 1.7), with the second squad at the gate stair and the timelines parting from day 1.
- **The heavy tail.** Two ambushes of `p2-5` at shift 100 (days 142 and 212: 10 and 12 dead, most on the lower ground west of the gate) are 16 of the paired rise.

### The stuck jobs

- **`bury` at shift 150 (and a `haul_to_stockpile` from tick 349,200): two dwarves shut in the gallery's room.** The gallery (west, planned day 142) has one way in until its stair is dug, the gap of its last wall. The kennel stood just south of it, and the tile outside the gap was its north-east corner, forbidden while the kennel is built (`placeEconomyBuilding`). The kennel is placed only once, so its corners were never opened. Two dwarves stood in the room as its last walls went up (days 143 to 144), could not step out, stood there sixteen days with their needs unmet and starved on day 160. Their corpses, and two stones of the stockpile the room was taken from, lay in a room nobody could enter: the board's labels join it to the fortress (22's labels do not see forbidden traffic), so their jobs were claimed and given back every hundred ticks (follow-up: [T-859-input-behind-forbidden-traffic](../../work/T-859-input-behind-forbidden-traffic.md)).
- **`plant` at shift 0: a flooded plot tile.** The tile (9,32,31, a surface plot on lower ground) stood under water at level 4, which no walker enters (22) and where a crop drowns (07 § Farm plots). The plants producer made the job anyway. That is the game's: a tile where a crop cannot stand is not plantable.

## Decisions made in the work

- **The kennel is looked at every time** (`keepKennel`), as every other surface workshop is, so its corners are opened once it stands.
- **The ground outside the gallery's way in is kept from workshops**: before a site is chosen, the row outside the last wall of both sites; once chosen, the tiles beside its opening.
- **A plot tile flooded to level 4 is not plantable** (a game rule, 07 § Farm plots, `PlantsProducer.flooded`, with a test beside T-355's).
- **The marksdwarves wait below for an ambush** met at the gate; the gallery is manned against a party that comes to the gate (a raid, a siege, a warning). An ambush springs on the dwarves outdoors and loiters by the gate; manned against it, the gallery cost marksdwarves and the ambushes on those maps killed more.
- Building the gallery in fewer trips, under the war dogs, or only after the watch has looked was not done: its builders were not the deaths.
