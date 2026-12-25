# T-1594 — The beavers' dam holds nothing back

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
