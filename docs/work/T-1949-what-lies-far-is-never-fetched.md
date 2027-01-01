# T-1949 — What lies far off is never fetched

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule that surprises · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

- **The bodies.** Forty skeletons lay 119 days before a pyre that waited for them (save 40). Of two jobs of the same priority the nearer is taken, and in a hall of 30 there is always a nearer one. Jobs says so if one asks it about the right row; [p] on the row cured it in two days.
- **The depot.** With a caravan at the gate, 86 goods marked. In five days 47 came, one helmet a trip.

## Proposal

1. A haul that has waited `n` days counts as one priority higher, and again after another `n`.
2. The page of a pyre, and of a tomb with no body, says why nothing comes: "40 bodies are to be brought: nearer work comes first. [p] raises it."
3. A hauler for the depot takes what he can carry of the marked goods at one place, as one for a stockpile does.

## Done when

A test with a far body and endless near hauls: the body is fetched within the days. A test with ten helmets on one tile marked for the depot: fewer than ten trips.

**Check:** `out/t-playtest-76-saves/40-su23-y5-pyre-waits`, `30-sp20-y5-ravens-and-trade`.
