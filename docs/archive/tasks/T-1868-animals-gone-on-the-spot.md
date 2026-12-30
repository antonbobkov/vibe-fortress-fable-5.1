# T-1868 — A frightened animal with no way out is gone on the spot

**Closed:** 2026-12-29.

**Source:** [faults in the rest of the code](../../../reports/audits/2026-12-29-faults-rest.md) · **Kind:** things that vanish · **Severity:** low · **Size:** S to mend, and a measurement · **Needs:** the measurement (it keeps more animals on the map) · **Status:** done

A wild animal that takes fright with a map edge within its perception leaves the map (08 § Wild behavior, `flee`). Whether it can come to that edge is not asked first. `edgeTile` tries four tiles, the ends of the animal's own row and column. When it can come to none of them, the animal is removed where it stands. The same happens to one whose time on the map is over.

**Shown:** a deer in a walled pen of 5 × 5 tiles, eight tiles from the edge, with a dwarf beside it: gone after 3 ticks.

**In played saves** (six, five days each), 16 wild animals left the map and 11 of them did so away from any edge: nine cavern beasts, among them five glow beetles in one hall, a mole hound and an ember newt; one rust grub; one boar at the surface. No dwarf stood within 12 tiles in sight of any of them. Of the 103 wild animals in those saves that have an edge within perception, 63 could come to none of the four tiles.

**What the player sees:** seldom anything. By the code a hunter whose quarry takes fright near the rim of a cavern would lose it before his eyes (not seen in play), and an animal walled in near the map's edge is gone, as the test shows.

**To mend:** in `fleesOffMap`, only an animal with an edge it can come to leaves; any other runs, as one further in does. One whose time is over and that has no way out may still go as now, when no dwarf sees it. Fliers have the same line (`fliers.ts`, `leave`).

**Check:** a unit test with the pen; then the long halls before and after, looking at the number of cavern beasts, meat from hunting and dwarves hurt. The code dates from 2026-09-20.

## Progress

Done 2026-12-29 ([report](../../../reports/audits/2026-12-29-cut-off-work.md)), with a smaller mend than the one above. An animal that leaves and can come to no edge goes where it is, as before, but not within 20 tiles and in sight of a dwarf on its level: there it runs, and is gone once none sees it.

The mend first written here (only an animal with an edge it can come to leaves) was measured and stays out: wild beasts hit dwarves 42% more often [8, 89].

Measured on twelve old halls, 80 courses of a year: none but vermin vanished in sight of a dwarf (38 in 40 courses without); wild beasts on the map, their blows and deaths are the same within the intervals. Meat is not settled: 29% less in the middle, most of it from one course, with an interval that holds zero.

Fliers keep the old line: they have no labels of connectivity, so they practically always find an edge.
