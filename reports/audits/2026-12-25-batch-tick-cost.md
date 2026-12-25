# Did the batches of 12-23 and 12-24 make a tick dearer?

## What was decided before the results were read

Written and pushed while run 51732589980 was playing its first fortress.

One job on one machine (`t-tick-cost-probe`, `test/perf/tick-cost.sh`, not for master) holds the old build f97987247 and the new one 10c397dd3 side by side.

1. **The same saves in both builds.** The old build plays six sweep fortresses (p0-1, p0-3, p0-5, p2-1, p2-4, p4-1) and saves. For each, the three saves of Year 1 nearest 25 dwarves, the three of Year 3 nearest 80, and the two largest raids of years 2 and 3, 300 ticks after they came; with the two saved fixtures (the Year 6 siege, the 80-dwarf furniture hall). Both builds load each save, run 200 ticks, and are timed for 2,000, by system, four times in the order old, new, new, old.
2. **The new build in its own halls.** The new build plays p0-1, p0-3, p0-5 and p2-4 too, timed by 14-day windows as the old one is. Its saves are timed three times as they are, and three times with every wild animal of a new species taken off.
3. A profile of each build over the same saves.

How it is judged:

- The measure is the ratio of ms a tick, new over old, by save, the four passes averaged first. The error is two standard errors over fortresses, a fortress's saves averaged first, so that saves of one fortress do not count as separate witnesses.
- *Dearer*: the ratio less its error is above 1, and the ratio is at least 1.03. *Not dearer*: the ratio with its error is below 1.05. Anything else is *not resolved*, and the passes are repeated on more fortresses once.
- The counts of dwarves, animals, hostiles and items are averaged over the timed ticks on both sides. Where they differ by more than 2%, the ratio is also given with that save left out.
- A system is looked into when its own difference is above its error and at least 0.03 ms a tick.

### Added after run 51732589980 was read, before the second run

- By the rules above: small halls *dearer* (1.063 ± 0.022); large halls and raids *not resolved* (1.018 ± 0.091 and 1.027 ± 0.081). In the large halls one save makes the whole width, the furniture fixture, where two dwarves die in the old build and none in the new; the eighteen sweep saves are all between 1.00 and 1.12. In the raids the fight itself goes another way in the two builds. Both are measured once more with three more fortresses (p0-2, p2-2, p4-4), as the rule says.
- No system reached 0.03 ms on the same saves; 08 came nearest (+0.029 ± 0.006). It was looked into all the same.
- In the halls the new build played itself, 11 was up to twice as dear in some fortnights of years 2 and 3. A profile led to 12's search for an input of one material, which is mended in e691ab42e. Run 51748417502 times old, new and mended (*fix*) on the same saves, new and mended on every Year 3 save of the new build's four halls, and the three whole plays of p0-1 and p0-3. The mended build must reach the same world hash as the new one after every replay and every fortnight's counts must be equal; otherwise it is not the same game and the mend is wrong.

### Added after run 51748417502 was read, before the third run

- Small halls *dearer* (1.083 ± 0.015). Large halls (1.064 ± 0.108) and raids (1.021 ± 0.053) still *not resolved*, and the rule allowed one repeat, so that stands. The width of the large halls is two saves: the furniture fixture, and p2-2's last day of Year 3, 2.2 ms in the old build and 8.4 in the new.
- That save was looked into. It is a siege that the hall holds in the old build's replay (68 dwarves to 63) and loses in the new one's (68 to 44). Dwarves driven out of their shelters look for food and drink inside them one or two times a tick, find nothing, and each look costs about as much in either build: the search is older than the batches. A second part is new, T-1556's search for a dressing's place. Both are mended in a0e9eb960.
- Run 51769301642 times old, new and mended on the same saves, and new and mended on the new build's own Year 3 saves. The same condition holds: equal world hashes and equal counts everywhere. It is a measure of the mend, not a third try at the large halls.
