# T-1523 — Artifacts: the captain's piece, and the road back of a lost one

**Closed:** 2026-12-23, in 7ccdaa309.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** T-1519, T-1520, T-1522 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## Decision

Departures from the design, and what it left open:

- The design of the artifact is saved with the pending arrival, not with the schedule's entry: a party may be warned of while the kind's next interval is already rolled.
- "Never weaker" is judged on the numbers a blow uses (damage a blow, armor, size) against the same type in the kit's own metal and quality, not on metal tier and quality apart: a common iron mace with Old edge beats a fine iron one and is used.
- Of a shield, a helm or a body piece a new one is the best the kit names; of weapons, any the kit names.
- An artifact it uses replaces the first piece its kit rolls in that slot. A captain wears the first piece of a slot and carries the later ones, as before, so a captain with an artifact helm still has the kit's second helm in its pack.
- Any artifact stolen, looted or carried off may come back, one that bandits took too. One that no captain can use (a great axe) comes back as well, carried only.
- A captain that leaves with its artifact is told by an event of its own, `CaptainArtifactLeft`; `ArtifactLost` is of the hall's own only.
- A caged captain sold to a caravan takes its artifact along as `sold`; before, what a creature sold in its cage wore was left without a holder.
- The cage's panel says what its creature carries, and a hint comes with the first such warning; both are additions.

## Measured

`test/perf/t1523_captain_probe.test.ts`, once on GitHub (15 jobs, adff3ddf7 and one job of 62244cf5f): the same seeds with no captain's artifact and with one forced on the captain of every raid and siege, in any year. `drawn` is the strongest that schedule peril 2 can draw (an axe, +50% to dwarves), `worst` the strongest any can (that and +30% damage).

| Seeds | Arm | Raids and sieges | Dwarves they killed | Dwarves dead of all causes | Halls lost |
|---|---|---|---|---|---|
| `defence-year` 1 to 8, cadences 20 and 35, peril 2 | none | 16 | 1 | 24 | 0 |
| | drawn | 16 | 2 | 26 | 0 |
| | worst | 16 | 4 | 27 | 0 |
| `three-years-p4` 1 to 6, shifts 0 and 100 | none | 71 | 28 | 192 | 0 |
| | worst | 71 | 30, of them 11 by the captain | 182 | 0 |

The bound holds: no hall is lost, and a raid with a named captain kills 0.2 dwarves more at peril 2 and 0.03 more at peril 4 on the mean, against one allowed. The chance (150 and 300 permille) and the budget (1 and the schedule peril) stay as designed. The defence-year hall says little by itself, since its cage trap takes the captain on most seeds, so the peril 4 seeds were added. Those raids mostly loot and go: what a captain carries rarely decides them.

### Again, with T-1529's numbers

2026-12-24, on f4f5d0d49 (runs 51596976912, 51596980812, 51596984698, 51596988511), after Old edge went from +30% to +50% and the killers from +50% to +75%. The same seeds, the arms `none` and `worst`; `drawn` lies between them and was not played.

| Seeds | Arm | Raids and sieges | Dwarves they killed | Dwarves dead of all causes | Halls lost |
|---|---|---|---|---|---|
| `defence-year` 1 to 8, cadences 20 and 35, peril 2 | none | 16 | 4 | 26 | 0 |
| | worst | 16 | 4 | 25 | 0 |
| `three-years-p4` 1 to 6, shifts 0 and 100 | none | 65 | 25 | 136 | 1 |
| | worst | 65 | 25, of them 6 by the captain | 138 | 1 |

The bound still holds: the raids kill no more dwarves with the piece than without it, against one more a raid allowed. The one hall lost is lost with and without it, so not to the piece. Nothing a captain may carry was changed. Both arms force a weapon; a captain in Stalwart armor (+8 now, +5 before) was not played, then or now.

## What to do

Part E whole: the draw at the warning, the second alert, never weaker than the kit (a rule with a test over every design), the piece in the captain's hand, its fall, its departure and return, theft and loot recorded. Raids were made harder on 2026-12-23 (T-1503), so the bound of section 11 is judged on today's master.
