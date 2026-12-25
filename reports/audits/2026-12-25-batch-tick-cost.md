# Did the batches of 12-23 and 12-24 make a tick dearer?

## What was decided before the results were read

Written and pushed while run 51732207997 was playing its first fortress.

One job on one machine (`t-tick-cost-probe`, `test/perf/tick-cost.sh`, not for master) holds the old build f97987247 and the new one 10c397dd3 side by side.

1. **The same saves in both builds.** The old build plays six sweep fortresses (p0-1, p0-3, p0-5, p2-1, p2-4, p4-1) and saves. For each, the three saves of Year 1 nearest 25 dwarves, the three of Year 3 nearest 80, and the two largest raids of years 2 and 3, 300 ticks after they came; with the two saved fixtures (the Year 6 siege, the 80-dwarf furniture hall). Both builds load each save, run 200 ticks, and are timed for 2,000, by system, four times in the order old, new, new, old.
2. **The new build in its own halls.** The new build plays p0-1, p0-3, p0-5 and p2-4 too, timed by 14-day windows as the old one is. Its saves are timed three times as they are, and three times with every wild animal of a new species taken off.
3. A profile of each build over the same saves.

How it is judged:

- The measure is the ratio of ms a tick, new over old, by save, the four passes averaged first. The error is two standard errors over fortresses, a fortress's saves averaged first, so that saves of one fortress do not count as separate witnesses.
- *Dearer*: the ratio less its error is above 1, and the ratio is at least 1.03. *Not dearer*: the ratio with its error is below 1.05. Anything else is *not resolved*, and the passes are repeated on more fortresses once.
- The counts of dwarves, animals, hostiles and items are averaged over the timed ticks on both sides. Where they differ by more than 2%, the ratio is also given with that save left out.
- A system is looked into when its own difference is above its error and at least 0.03 ms a tick.
