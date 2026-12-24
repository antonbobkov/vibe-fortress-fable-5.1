# T-1540 — Artifacts and inspiration: four loose ends of the second release

**Closed:** 2026-12-24, in 1fd2b95eb, 08740c4c7, adcb22bd1, 39ea48cbc.

**Source:** the play-through of the second artifacts release, 2026-12-24 · **Size:** S · **Needs:** nothing · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md).

## What to do

1. **How to get what an idea lacks.** The idea's page says "1 totem, have 0", and not where a totem comes from. Under a missing line say it as an order does for its inputs: the recipe and its workshop, or that a trader or a hunt brings it.
2. **A ruin's artifact is ours when it is fetched.** It counts as found and borne at the order, before anybody has gone for it. A dwarf fetches it, and then it is.
3. **The captain's body under Hearth.** Nobody strips it while the alert stands. That is right with raiders about; when none is left on the map and the alert is only not yet lowered, the piece should be fetched, or the alert's line should say why it waits.
4. **The captain's gold mark on a shared tile.** With an archer on the same tile the archer is drawn and the mark is lost: the one who carries an artifact comes first, or the mark is drawn for the tile.

## Done when

Each is built with its spec line and a small test, or left with a reason.

## Decision

1. As an order's inputs are said, from the same code (`src/ui/input-step.ts`), a dim row under each line that is short; every heart an idea can ask for has its words.
2. An order for an artifact that is nobody's yet makes a `fetch_artifact` job for any hauler (16 § Bearing an artifact, *Fetched first*). It is found when a dwarf takes it up, and borne at once after that. A squad's look at kit took one from afar by the same fault; it no longer does.
3. The line says why, and nobody is sent. The doors stay locked until the alert is lowered, and only the player can say that the field is safe: the all-clear names what lies out there and the key that lowers the alert, and the body's view says what the stripping waits for.
4. Both: of one rank whoever has an artifact comes first on its tile, and in glyphs the tile keeps the mark while the others take their turns. A foe beside such a captain draws in his colours, as red on gold cannot be read otherwise.
