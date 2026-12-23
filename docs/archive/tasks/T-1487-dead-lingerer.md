# T-1487 — Unquiet dead B: the lingerer, its haunt, its price, and the grave that ends it

**Closed:** 2026-12-23, in 9d425a44a.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-b) · **Size:** L · **Needs:** T-1482 · **Status:** open

## What to do

- Part B without the habits and wishes tables; the wish is `a_grave` only.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `ling_unburied`, `ling_lost_body`, `ling_cap`, `ling_harmless`, `ling_once`, `ling_save`.

## Decision

- There is no `lingeringSince` and no list of those who have lingered: 10 keeps the dead not laid to rest (`unlaid`), noted at their death. A save from before has none, so its old dead never walk in; one that lingers or is buried leaves the list, so none lingers twice.
- The haunt's workshop is worked out at the death from the trade the dwarf last raised, not kept on every dwarf as its last workshop, which would move every run.
- It keeps its entity by day and only loses its place on the map, so Look reads it by day from the Units panel; the alert says so.
- Its cause of death is worded as the death's log line; the date has its year in Look.
- One laid to rest by day stands a last night and goes at the sunrise after it.
- On a tile with others, the glyph takes its turn, last; alone it alternates with what is under it. With Reduced motion it is steady.
- "Costs" says "until laid to rest"; the number is the row's.
- The legend's line says why it left; the grave's is "left for a grave".
- `bodyState` knows `walking`, and the newcomers wait on it; nothing returns it until a bone-caller raises a dwarf (T-1493).

## Progress

Built on t-dead-lingerer.
