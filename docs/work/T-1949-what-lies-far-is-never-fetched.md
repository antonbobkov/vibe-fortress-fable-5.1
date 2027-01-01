# T-1949 — What lies far off is never fetched

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule that surprises · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** in work

- **The bodies.** Forty skeletons lay 119 days before a pyre that waited for them (save 40). Of two jobs of the same priority the nearer is taken, and in a hall of 30 there is always a nearer one. Jobs says so if one asks it about the right row; [p] on the row cured it in two days.
- **The depot.** With a caravan at the gate, 86 goods marked. In five days 47 came, one helmet a trip.

## Proposal

1. A haul that has waited `n` days counts as one priority higher, and again after another `n`.
2. The page of a pyre, and of a tomb with no body, says why nothing comes: "40 bodies are to be brought: nearer work comes first. [p] raises it."
3. A hauler for the depot takes what he can carry of the marked goods at one place, as one for a stockpile does.

## Done when

A test with a far body and endless near hauls: the body is fetched within the days. A test with ten helmets on one tile marked for the depot: fewer than ten trips.

**Check:** `out/t-playtest-76-saves/40-su23-y5-pyre-waits`, `30-sp20-y5-ravens-and-trade`.

## Progress

**Built.**

- *Proposal 1, as an order and not as a priority.* Of hauls of one effective priority, those that have waited `HAUL_WAIT_DAYS` more times go first, and only then the nearest (11 § Assignment, *A haul that has waited*). It holds for the labor hauling at priority 6 or later. So nothing with a priority of its own (food, work, care, a patient, an order the player raised) can ever stand behind an old haul, and dwarves' needs come before work as they did.
- *Proposal 3.* A hauler for the depot takes along what lies with his load or a tile from it, to the weight of one heavy thing (11 § Hauling). Hauls to a stockpile carry one good or stack and did so before: the table of the proposal was wrong there, and it stays so.
- *Proposal 2, for the pyre only.* Its page says how many bodies wait and when their turn comes. A tomb's bodies are brought by `bury`, a job of priority 5 that no haul comes before, so that page needs no such line.

**The turns for stockpile room are left alone.** A haul that hands its room on after a day is made anew, so it starts again. Letting the new haul inherit the wait was tried: it takes the gain away, as in a full hall nearly all hauls to stockpiles are then old (save 40: 44 loads to buildings in ten days instead of 92).

**Ten days of five saves** (loads brought to buildings, as a pyre, and to stockpiles; then, at the end, the loads for buildings that still wait and all hauls older than ten days; before → now). Nobody gave an order.

| Save | To buildings / to stockpiles | For buildings, waiting | Hauls older than ten days |
|---|---|---|---|
| 37 | 0/131 → 77/155 | 32 → 5 | 44 → 0 |
| 40 | 8/183 → 92/162 | 36 → 5 | 51 → 0 |
| 42 | 52/173 → 50/168 | 0 → 0 | 0 → 0 |
| 44 | 7/44 → 7/44 | 0 → 0 | 0 → 0 |
| 30 | 2/94 → 35/43 | 29 → 35 | 42 → 0 |

In save 30 a raid of 24 comes on the way; with nobody playing 5 of 15 died in it instead of 2. One fight says nothing either way; the long halls do.

## The rule for keeping it down, written before the long halls were run

Twelve halls of nine years in pairs, each hall with the code and without it (cbeecf6f6) on one machine (first meant against the base run 52756220690, which is of an older master).

- **Keep** when the 95% interval of the difference of none of these lies wholly on the bad side: things made a dwarf a year, goods lying about, dead, mood.
- **Take proposal 1 out again** when things made a dwarf a year fall by more than 3% with an interval that leaves out zero, or when deaths or the mood are worse with an interval that leaves out zero.
- A number whose interval holds zero counts as no change, whatever its middle.
- A tick with 3,000 goods waiting takes no longer than before, within the noise of the runs without the change; else the rule is made cheaper before anything else.

## Measured

**A tick with 3,000 goods waiting** (about 2,000 jobs, 40 dwarves, 1,500 ticks; old and new by turns on one machine, 15 rounds; new against old with the 95% interval). The first three versions were too slow by the rule, so the board was made cheaper: no full sort of the candidates, the keys found by their head, no copies of jobs asked every tick. The same saves play to the same hash with and without these.

| | Mean tick | Median | Worst of 100 |
|---|---|---|---|
| First version | +7.2% (+6.6 to +7.9) | +6.8% | −2.0% (−4.2 to +0.3) |
| No full sort | +2.4% (+1.0 to +3.8) | +0.1% (−1.1 to +1.4) | −9.2% (−11.4 to −6.9) |
| Keys by head | +1.5% (+0.2 to +2.7) | −1.9% (−3.2 to −0.7) | −13.0% (−15.0 to −10.9) |
| No copies, as built | −1.6% (−2.6 to −0.6) | −2.2% (−3.5 to −0.9) | −13.3% (−15.1 to −11.4) |

In those ticks 166 hauls are done instead of 110.
