# T-1868 — A frightened animal with no way out is gone on the spot

**Source:** [faults in the rest of the code](../../reports/audits/2026-12-29-faults-rest.md) · **Kind:** things that vanish · **Severity:** low · **Size:** S to mend, and a measurement · **Needs:** the measurement (it keeps more animals on the map) · **Status:** open

A wild animal that takes fright with a map edge within its perception leaves the map (08 § Wild behavior, `flee`). Whether it can come to that edge is not asked first. `edgeTile` tries four tiles, the ends of the animal's own row and column. When it can come to none of them, the animal is removed where it stands. The same happens to one whose time on the map is over.

**Shown:** a deer in a walled pen of 5 × 5 tiles, eight tiles from the edge, with a dwarf beside it: gone after 3 ticks.

**In played saves** (six, five days each), 16 wild animals left the map and 11 of them did so away from any edge: nine cavern beasts, among them five glow beetles in one hall, a mole hound and an ember newt; one rust grub; one boar at the surface. No dwarf stood within 12 tiles in sight of any of them. Of the 103 wild animals in those saves that have an edge within perception, 63 could come to none of the four tiles.

**What the player sees:** seldom anything. By the code a hunter whose quarry takes fright near the rim of a cavern would lose it before his eyes (not seen in play), and an animal walled in near the map's edge is gone, as the test shows.

**To mend:** in `fleesOffMap`, only an animal with an edge it can come to leaves; any other runs, as one further in does. One whose time is over and that has no way out may still go as now, when no dwarf sees it. Fliers have the same line (`fliers.ts`, `leave`).

**Check:** a unit test with the pen; then the long halls before and after, looking at the number of cavern beasts, meat from hunting and dwarves hurt. The code dates from 2026-09-20.
