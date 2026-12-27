# T-1789 — Arrows fly between two walls that touch at a corner

**Source:** [play-test 57](../../reports/audits/2026-12-26-playtest-57.md), finding 1 · **Kind:** bug · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Forgehold, Autumn 18, Year 2, the first goblin raid. The game had told me that the hall lay open at (52,59,z29), "on a ramp: a wall or a door on the tile inside it would shut it". I built that wall and the line stopped. In the raid the log said "The goblins find no way in". But two archers stood on the ramp at (53,59) and wounded five dwarves in the hall. The ramp touches the hall's floor tile (52,60) only at a corner. The other two tiles at that corner, (52,59) and (53,60), are both walls.

Save: `out/t-playtest-57-saves/s6-autumn17-y2-goblins.deepholm`, twelve hours before they come.

## Cause

`lineOfSightRanged` in `src/systems/combat/ranged.ts` walks the tiles of `bresenham2D`. On a diagonal step it goes from one tile to the next and never looks at the two tiles beside the step. `linesOfSightFrom` in the same file must give the same answers. 22 § Edges forbids a walker that same step ("no cutting corners through solids"). 22 § Line of sight says nothing of it.

## What to do

1. A line stops at a diagonal step when **both** tiles beside it block a missile. With one of them open it passes, as now.
2. The same rule for `lineOfSightRanged`, `linesOfSightFrom`, `bresenhamRay` (the missile's own flight) and 22's `lineOfSight`. The tiles shown red then agree with it.
3. Say it in 22 § Line of sight and 16 § Ranged resolution.

## Tests

- Two rooms that touch at one corner: no line of sight either way, and no tile under fire.
- The same with one of the two walls taken out: a line both ways.
- A fortification beside the step keeps the rule it has today.
