# T-1523 — Artifacts: the captain's piece, and the road back of a lost one

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** T-1519, T-1520, T-1522 · **Status:** open

Part of [T-1517](T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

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
- Bearing and the gold: the Threats rows, the banner's row and the captain's view are in the value colour until T-1526's palette is on the same branch.

## What to do

Part E whole: the draw at the warning, the second alert, never weaker than the kit (a rule with a test over every design), the piece in the captain's hand, its fall, its departure and return, theft and loot recorded. Raids were made harder on 2026-12-23 (T-1503), so the bound of section 11 is judged on today's master.
