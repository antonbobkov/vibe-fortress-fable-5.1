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

## The rule for keeping it down, written before the long halls were run

Twelve halls of nine years in pairs, against the base run 52756220690.

- **Keep** when the 95% interval of the difference of none of these lies wholly on the bad side: things made a dwarf a year, goods lying about, dead, mood.
- **Take proposal 1 out again** when things made a dwarf a year fall by more than 3% with an interval that leaves out zero, or when deaths or the mood are worse with an interval that leaves out zero.
- A number whose interval holds zero counts as no change, whatever its middle.
- A tick with 3,000 goods waiting takes no longer than before, within the noise of the runs without the change; else the rule is made cheaper before anything else.
