# T-1789 — Arrows fly between two walls that touch at a corner

**Closed:** 2026-12-26.

**Source:** [play-test 57](../../../reports/audits/2026-12-26-playtest-57.md), finding 1 · **Kind:** bug · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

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

## Decision

As picked. Reproduced first: over two rooms that touch at a corner all three lines said yes. `cornerShut` (`combat/ranged.ts`) is the rule for `lineOfSightRanged`, for the missile in flight (`stepShut`) and for the held shot's look past its target; `linesOfSightFrom` and 22's `line` have it inlined, and a test over broken ground holds the five answers to be one.

- **The rule is read as the missile flies**, not when `bresenhamRay` writes its tiles down: a door may shut meanwhile.
- **A slit cut in the corner itself still shoots.** A step onto a fortification or off it is never shut, or the corner slits of today's gatehouses would go blind.
- **Trees and boulders count** as walls do, since they stop a missile too.
- **Play-test 57's hall**, from its save: of the tiles inside, 18 lay under fire from the ramp at (53,59) before, none after. In a replay without a player no archer came to that ramp, before or after.
- **Speed**, over the siege fixture (55 shooters, a square of 25 by 25 each): the many lines of the fire line 3.6 ms before, 4.6 after; a day of the siege is the same within the noise.
- **Not changed:** a blow still reaches past such a corner (16 § Behaviour, the 8 tiles beside).
