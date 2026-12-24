# T-1521 — Artifacts: one in every vault, and the king's relic

**Closed:** 2026-12-23, in 43a978a32.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** M · **Needs:** T-1519; reaches master with T-1520 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## Decision

Departures from the design:

- The depth constants are 10 and 8, not 9 and 6: no vault of 200 generated maps (308 vaults, run 51513885899) lay lower than z 7, so a budget of 5 would never have come. The shares are 60% at 3, 26% at 4, 14% at 5 (section 11 wants about half, a third, the rest; the levels are whole, and this is the nearest).
- A staff's gem is one a spell a dwarf may cast asks for, never brimstone: the rule of the battlefield's dead runecaster.
- The carving's word for armor is "a piece of armor", and the Threats panel keeps what a carving names under its vault while it is shut, for the log scrolls away before the player decides.
- The opening keeps its own line; the artifact's (`announce.artifact.gained.vault`, T-1519) follows it on the same tick.
- A carving read after the vault is open names no artifact: it is laid by then.

No recorded golden moves: `world-hashes.json` hashes no vault record, and its generated map is unchanged, which shows that no tile of it moved. A new map's saved state differs by the vaults' new entries.

## What to do

Part C whole: the pass on `terrain.artifacts` at stage 10a, the budget by depth, the carving's sentence, the opening's alert, the relic at budget 6, the Hollow vault's quirk. New maps' world hashes move once, by the explicit script; nothing else of a map changes.
