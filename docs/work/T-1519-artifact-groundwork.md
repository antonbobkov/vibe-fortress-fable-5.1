# T-1519 — Artifacts: the tables, the item, the generator and the shared contract

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** nothing · **Status:** open

Part of [T-1517](T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Tasks 1 and 2 of the build plan and the contract the other parts build on.

1. The contract first, pushed as a milestone of its own: `Item.art`, the state fields, commands, events, thoughts, announcements, constants and stream names of section 5, declared and documented; `items.designArtifact`, `items.layArtifact`, `items.effect`, `items.artifacts()` with their signatures.
2. `itemTraits`, `killerKinds` and `itemQuirks` with every row of section 3, the wave each belongs to, the item classes, the metal lists and budgets by source, the loader's checks, `03-content/artifacts.md`, `row-order.md`.
3. The generator, the name, the worth factor, the cap toward renown, 13's list of artifacts, ArtifactGained and ArtifactLost, the guards of part G rule 7 on scope commands.
4. A plain text form of the item view (every line of A5), so that a road can ship before the look (T-1526).

A command or an event nobody emits yet is declared only where the checkers allow it; else its part adds it.
