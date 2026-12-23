# T-NEW — A foe slower than its quarry never takes a step while the quarry walks

**Source:** T-1495 (`reports/audits/2026-12-23-unquiet-dead-fights.md`) · **Severity:** major (the walking dead, a barrow's keeper and the hollow maw only move at someone who stands still) · **Size:** S to build, M to judge · **Needs:** a sweep · **Status:** open

## Why

`MovementHelper.walkTo` (`src/core/movement.ts`) starts a new walk each time its target tile changes: it drops the path and sets `Motion.progress` to 0. A chaser is sent to its target's tile every tick (16), so each step the target takes throws away the part of a step the chaser had made. A dwarf steps about every 7 ticks. A restless dead (speed 90) needs 11 ticks for a straight step, a barrow wight (105) 10, a revenant (120) 8 or 9, and a diagonal step takes 1.4 times as long. So while the dwarf walks, they stand.

Seen in a traced fight on `flat-test`: a barrow wight with a dwarf as its target, ten tiles off and walking toward it, stood on its tile for the 75 ticks the dwarf took to arrive, its progress rising to 630 and back to 0 with every new path.

## What to do

- Keep the progress made toward the next step when a walk is given a new target from the same tile, or keep following the old path until the new one is ready.
- It moves every fight with a chase in it, and every world hash with one: judge it with a paired sweep, and re-measure the arenas of the slow kinds.

## Spec

- `docs/02-systems/22-pathfinding-and-spatial.md` § Movement.

## Done when

- A test: a creature of speed 90 sent after a dwarf that walks away at 150 for 100 ticks has moved at least six tiles.
- The sweep's verdict is filed.
