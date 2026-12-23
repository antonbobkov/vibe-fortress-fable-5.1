# T-1488 — Unquiet dead B: habits and wishes

**Closed:** 2026-12-23, in 9d425a44a.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-b) · **Size:** M · **Needs:** T-1487, T-1484 · **Status:** open

## What to do

- The two tables of part B and their lines.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `ling_grave_always`, `ling_wish`, `ling_habit_ends`.

## Decision

- The habit goes by the first trait only, and nothing of it is stored but the night's company and when the log last told of it; the wish is chosen by the dead dwarf's id, with no draw.
- `stoic`, `ascetic` and `patient` have no row: Look says "Only stands." for them, and for a habit that is over.
- A tidy one also takes what a haul job names while no one has reserved it; the job is cancelled by the move.
- The door rattles and stays shut; it is heard within `RATTLE_RADIUS` of the door.
- A trap's kill grants `my_killer`; a killer that was a dwarf gives no such wish.
- The friend or grudge comes to the haunt beside the lingerer, by night under a `calm` alert, by part A's visit (`SatWithTheDead`); who comes for the grudge pours one drink of the stocks, when there is any.
- Look adds an `or` row, the grave, under any other wish.
- The watchman's line gives the season of its death, not its year.
- `raised` in `dwarves/lingering.ts` is the one place for a body that walks (14's `buildings.walks`, and the `Risen` itself, a tick sooner): such a dwarf neither begins to linger nor is seen, and does again by the same rules when the risen has fallen, its days counted from its death. One that lingered before keeps its place in the list and its price meanwhile.

## Progress

Built on t-dead-lingerer. Sweep: skipped (light-testing week).
