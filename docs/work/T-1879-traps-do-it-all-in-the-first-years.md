# T-1879 — In the first two years the traps and the door do it all

**Source:** [play-test 65](../../reports/audits/2026-12-29-playtest-65.md), finding 2 · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** a measurement, then the owner's word · **Status:** open

Goldstair, peril 3. One corridor four tiles long: three stone-fall traps, a door that locks on alert, a cage trap in front. It cost four stones, a cage and a few mechanisms, built before Autumn of Year 1.

| What came | What the hall did | Cost |
|---|---|---|
| ambush of 5, Autumn 9 of Year 1 | door shut, squad called | none: 1 caged, 1 dead, 3 fled |
| raid of 11, Autumn 10 | door shut, 38 hours | the depot, a goat, a sheep, 12 berries and a goblin corpse |
| ambush of 5, Spring 11 of Year 2 | door shut, two squads called | none: 1 caged, 1 dead, 3 fled |
| raid of 16 with a picklock, Autumn 2 of Year 2 | door shut, 29 hours | the depot |
| ambush of 6, Autumn 13 of Year 2 | **nothing at all**: I missed the pause and ran on at Calm | none: 1 caged, 1 dead, 4 fled |

Four or ten soldiers were called each time but the last, and never struck a goblin: on Active they go at foes they see, and through a hill they see none. The picklock, who is meant to be the answer to a locked door, came three hours ahead of the other fifteen and walked into the cage trap that stood in front of it.

Play-test 64 found the same of great hordes at a narrow door in Years 4 and 5. T-1749 has the dull day behind the door. This one asks whether the first two years should be won by five traps.

**To measure first:** over the sweep's halls at peril 3, how many ambushes and raids of Years 1 and 2 end with no blow struck by a dwarf, and how many picklocks reach a door.

**Then, to choose from:** a picklock comes with the first of the band, not alone; a picklock sees a trap he has walked up to; an ambush whose first goblin is caged waits farther off instead of coming on one after another.

**Check:** `out/t-playtest-65-saves/`: `s10-au2` (a week before the first ambush), `s23-sp11-y2-ambush`, `s27-au2-y2-raid-picklock`, `s28-au13-y2-ambush3`.
