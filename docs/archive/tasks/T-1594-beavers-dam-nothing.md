# T-1594 — The beavers' dam holds nothing back

**Closed:** 2026-12-24.

**Source:** t-loose-ends, 2026-12-24, asked for by T-1568's list for the sweep · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The log says "Beavers have dammed the brook", and 08 § Habits, works_terrain, and `docs/fun-features.md` say that the brook runs dry below the dam and that the dam is a way across. In the sweep's own games neither happens.

- 14 games of temperate forest and taiga (130 days to three years; probe `test/perf/loose_ends_probe.test.ts`) had 43 dam tiles. Each took its own tile off the brook's wet tiles and no more: with all six standing in `three-years-p4-4`, 47 to 49 of 53 stayed wet for the 300 days left.
- No dam joined the banks. Nobody crossed on one but magpies and ravens.
- So the dams cost no hall a drink: in the three games at peril 0, where no raid muddles the count, two dwarf-hours at thirst 85 or more in 441 days with a dam. The harm the design meant, thirst, isn't there, and neither is the bridge.

## Why

Two causes, and mending one alone changes nothing:

- **The tiles don't make a row.** The next tile is the bed nearest the first dam, the lowest index first. A brook that bends is two or three tiles wide, and the six tiles lie along it: (22,43), (20,42), (19,40), (19,41), (18,39), (16,37) in `three-years-p4-4`.
- **A whole dam dries nothing either.** With both tiles of the brook's width walled by hand, all 20 wet tiles below held water for the twelve days watched, 57 units in all against 56 with no dam. By 04's rule a unit moves only to a tile two levels lower, or evens out: a bed that falls one level at a time comes to rest, and a sink drains only what comes to it.

## What to do

My pick: make it a real dam to look at and to walk on, and leave the water alone.

1. The next tile closes the row: of the beds that fit, the one that leaves the fewest open tiles across the brook at the first dam. Once the row is shut the pair is content, and starts again when a tile is taken down.
2. Then the dam is a way across, for raiders too, as the design has it. Count in a sweep how many war parties use one.
3. The two sentences about the dry brook go, from 08 and from `docs/fun-features.md`.

Not picked: a brook that does run dry below. It needs a change of the fluid rules for every map with a brook, and it takes the water from a hall that did nothing wrong. If the owner wants the harm, it is a task of its own, with a paired sweep.

## Done when

A beaver pair on a bending brook shuts it from bank to bank in a unit test, a walker crosses there, and the texts say what is so.

## Outcome

2026-12-24. The beavers shut the brook from bank to bank, and whoever comes walks across on the dam. The rules are in 08 § Habits, works_terrain.

Two causes beside those above, found while building:

- **Nobody can stand on a wall.** The tile over a wall is open air to a walker (22 § Passability), so even a whole row of walls would not have joined the banks. A dam tile is now the wall on the bed and a floor on it at the banks' level.
- **No dwarf could take a dam down.** `remove` is done from beside the tile on its own level, which for a wall on the bed is water or rock. The floor comes down from the bank, and the wall goes with it. The log is put on the bank, not in the water.

Decided here:

- The row is planned whole before its first tile: at most six beds, a tree for each, two banks that no ground joins within eight tiles (`DAM_ROUND_TILES`). With none to be had, nothing is laid. A row can still be left half done when the beavers are killed or leave.
- The note is given when the row is shut, and again when it is shut anew after a tile was taken down. That is three days later at the soonest, so it does not run on.
- `HabitActed`'s `tile` for a dam is the floor and not the bed, so a click on the line shows the bank's level.
- The dam is drawn as T-1567 picked it: the heap of logs, `╪` in glyphs.
- Walls strewn by older saves stay where they are and do not count toward the six.

Probe (`loose_ends_probe`, run 51722751375; eight games of 240 days, peril 2 and 4, temperate forest and taiga): two dams, each one tile, and both joined banks that nothing else joined. Of 144 war parties none set foot on one; dwarves, wolves, a bear, elk and deer did. The two games had their first dam on the same days as before the change (23 and 21). Not a paired measurement: what the crossing costs a hall is not known.
