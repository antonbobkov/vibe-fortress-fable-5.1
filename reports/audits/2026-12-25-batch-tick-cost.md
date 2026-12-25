# Did the batches of 12-23 and 12-24 make a tick dearer?

**Yes, by about 5% on the same hall, and not by a fifth.** The old build is f97987247, the new one 10c397dd3. Two costly searches were found on the way and mended without changing a world. With them a large hall costs about what it did; a small one still costs about 5% more.

## The figures

Mean ms a tick, the same saves in both builds, on one machine in turn. "Even" leaves out the saves where dwarves, hostiles or items differ by more than 2% between the builds. The error is two standard errors over fortresses.

| Halls | Run | Old → new, all | Old → new, even | New → mended, all | Old → mended, all |
|---|---|---|---|---|---|
| Small, Year 1, 11 to 19 dwarves (27 saves, 9 fortresses) | 2 | ×1.083 ± 0.015 | the same | | |
| | 3 | ×1.062 ± 0.012 | the same | ×0.992 ± 0.011 | ×1.054 ± 0.015 |
| Large, Year 3, 49 to 80 dwarves (28 saves, 10 fortresses) | 2 | ×1.064 ± 0.108 | ×1.048 ± 0.006 (26 saves) | | |
| | 3 | ×1.066 ± 0.115 | ×1.045 ± 0.010 (26 saves) | ×0.948 ± 0.060 | ×1.010 ± 0.098 |
| Under a raid (19 saves, 10 fortresses) | 2 | ×1.021 ± 0.053 | ×1.057 ± 0.013 (14 saves) | | |
| | 3 | ×1.018 ± 0.050 | ×1.051 ± 0.012 (14 saves) | ×0.954 ± 0.052 | ×0.971 ± 0.061 |
| The new build's own halls, Year 3 (32 saves, 4 fortresses) | 3 | | | ×0.874 ± 0.091 | |

Run 2 is 51748417502 (Xeon 6975P-C) and run 3 is 51769301642 (EPYC 7763). Both read the same saves and reached the same worlds, so run 3 is a second machine and not new evidence about other halls. Run 1, 51732589980, had six of the fortresses and gave ×1.063 ± 0.022, ×1.018 ± 0.091 and ×1.027 ± 0.081.

By the rules set beforehand, small halls are *dearer*. Large halls and raids over all their saves are *not resolved*; over the even ones they are *dearer*.

**The fifth.** Four whole three-year plays, once a build: p0-1 332 → 371 s (+12%), p0-3 +12%, p0-5 +11%, p2-4 +1%. The +21% of the first report was p0-1. The rest of the difference there is the new hall's own history, more dwarves among it, and the thread search below.

## Where it goes

- **The animals (08), +0.02 ms in a small hall and +0.03 in a large one.** This is the largest steady part, and passes the 0.03 ms mark in run 3. A profile spreads it over many small parts of the new habits, none above about 0.007 ms. There is no one thing to mend. Taking the new species off the new build's own halls (run 1) saves 4.7% ± 4.0 in small halls and nothing measurable in large ones (×1.001 ± 0.014).
- **Dwarves (10) and jobs (11), +0.007 to 0.009 ms each in a small hall.** The rest is smaller.
- **The dear moments.** Two searches cost far more than all of that, now and then:

| Search | When | In the old build too? |
|---|---|---|
| A workshop's input of one material (12) asked the whole stock once for every material in the table, up to four times a tick | A hall holds thread, but no two of one material | Yes; 50 more materials made it dearer |
| A sheltered dwarf's look for food and drink (10), 35 searches of the map when there is nothing to find | A siege breaks into the hall | Yes; the cost of a look is about the same |
| Where a dressing lies (17), one search a place for each kind, each patient | Wounded, with a party on the map | No; T-1556 |

**The siege that made the large halls so uncertain** is p2-2 on the last day of Year 3: 2.2 ms a tick in the old build, 8.4 in the new. The replays part ways. The hall holds in the old one (68 dwarves to 63 in 2,400 ticks) and falls in the new one (68 to 44), and dwarves without a safe shelter look for food up to twice a tick. This is one replay of one siege: it says what a falling hall costs, not that the new build loses more halls.

## What was mended

| | Before | After |
|---|---|---|
| p2-2-d336, ms a tick (run 3) | 12.32 | 6.81 |
| – dwarves (10) | 7.34 | 3.58 |
| – jobs (11) | 3.03 | 1.23 |
| – the worst tick, mean of four | 183 | 84 |
| Year 3 halls of the new build, jobs (11) | 0.607 | 0.386 (−0.222 ± 0.153) |

- e691ab42e: an input of one material reads the materials in stock, once (`items.availableByMaterial`).
- a0e9eb960: a search for the nearest places takes them in one pass (`onePerTile`); the contained items of a search's types are kept while no item changes its type or container; a dressing's place is found by one search.

**The worlds are the same.** New and mended reached equal hashes after every replay (106 of 106, none unstable) with equal counts, and the goldens did not change. The first mend alone was also played for three whole years twice (p0-1, p0-3) with equal counts in every fortnight.

## Left as a choice

A sheltered dwarf that finds nothing to eat inside sets itself no time to look again, so it looks at its every decision. A pause would make a falling hall cheaper still, but it changes when dwarves eat in a siege, so it was not made: [the work file](../../docs/archive/tasks/T-1624-sheltered-dwarf-looks-for-food-at-every-decision.md).

## What remains uncertain

- "Even" was applied to dwarves, hostiles and items, not to animals as the plan says. The new build has more wild animals nearly everywhere, which is part of what is measured. With animals counted too only 8 saves are left (run 2: ×1.07, one save; ×1.045 ± 0.032; ×1.049 ± 0.013).
- Leaving out uneven saves leaves out the fights that went another way. What a tick costs in those is not a comparison of the builds.
- The small halls had 11 to 19 dwarves, not the 25 asked for: the sweep's halls are no larger in the days saved.
- The second mend was not played for whole years. Its evidence is the hashes of the replays, the unit tests against the old search, and the goldens.
- p2-2-d336 is still 2.4 times the old build's. A profile spreads the rest over the lost fight: shelters, ways and work looked for again and again.
- Whether ghosts, inspiration, the great beasts and the warnings cost anything apart was not measured one by one. No system they live in rose by 0.03 ms.
- Everything after 10c397dd3 is unmeasured.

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
