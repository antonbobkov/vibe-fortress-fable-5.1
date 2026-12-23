# T-1503 — A hostile slower than its quarry stands still for as long as the quarry walks

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 1) · **Severity:** major — the drowned and the revenant were seen to freeze in the open while the dwarf they hunt walked past · **Size:** M · **Needs:** nothing · **Status:** open

## Why

Thunderrest (`test-1` region 1262), Summer 13 of Year 1, a mist night. Egil walks from (56,34) toward (53,28); the drowned dead that hunts him stands at (53,26) and does not take one step from tick 49139 to 49188. Traced: its `Motion.pathId` changes as Egil steps (1368 to 1374), its `progress` climbs to 630 to 720 of the 1000 a step costs, then falls to 0. Borin the revenant (speed 0.12) froze the same way at (34,40) on Autumn 1. On screen the dead stand like posts until the dwarf stops, and only then come on.

Combat calls `walkTo(id, tileT, 'combat')` with the quarry's present tile every tick (`src/systems/combat/index.ts`, about line 693). When the target tile is new, `walkTo` (`src/core/movement.ts`, about line 249) calls `stopWalking`, which clears the path and its `progress`, asks for a new path and returns `pending`; `follow` starts that one at `progress: 0`. A mover whose step takes longer than its quarry's never finishes one: at speed 0.09 a step is about 12 ticks, against about 8 for a dwarf. By their rows the restless dead (0.09), the risen (0.09) and the barrow wight (0.105) should be caught by it too; only the drowned and the revenant were traced. A faster hostile should lose part of a step at each tile its quarry takes, and so be slower than its row says; that was not measured.

## What to do

Keep the part of a step already walked when a walk is pointed at a new target: go on along the old path while the new one is pending (toward where the quarry was, which is right for a mindless thing), and carry `progress` over when the new path is followed. Decide which movers this holds for (every `walkTo` caller, or only the `combat` urgency), and measure: slow hostiles become more dangerous, and T-1495 measures the dead.

## Spec

- `docs/02-systems/22-pathfinding-and-spatial.md` (§ the movement helper, `moveAlongPath` and `walkTo`): say what a new target does to `progress`.
- `docs/02-systems/18-threats-monsters-and-raids.md` § Mist nights: "slow, `mindless`", which is not still.

## Tests

- Movement: a mover at speed 0.09 whose target moves one tile every 8 ticks steps at its own rate.
- Combat: a `drowned_dead` ten tiles from a dwarf that walks along a wall follows it, and is never on one tile for two of its own steps while it has a way.
