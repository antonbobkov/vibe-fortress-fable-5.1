# T-939 — Buildings, furniture, workshops and their states on the graphical map

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-935 · **Status:** open

Phase 3. Owns `layers/buildings.ts`; parallel with the other layer tasks and the art batches (which supply the pictures by key).

## Why

Workshops, furniture, doors, bridges, levers, traps and the hearth in graphics mode ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Buildings).

## What to do

- `layers/buildings.ts`: each building tile from the scene: the key `building:<id>` resolved through its fallback, the footprint piece by offset and orientation, the facing from the orientation and the camera's turn, the material tint, the stage (planned at half opacity in `text_dim`, the shared scaffold, a wreck darkened), the states of 23 › Buildings, the hearth's pulsing glow, a cage's creature, packed charges.
- The workshops' working loop while a job runs (the scene's `working`).
- The shared art the layer needs before the art batches land: the scaffold (`building:scaffold`) and the generic crate (`building:generic`), in `render/sprites/art/buildings-base.ts`.

## Files

Owns: `src/render/iso/layers/buildings.ts`, `src/render/sprites/art/buildings-base.ts`.

## Spec

Written: 23 › Buildings.

## Tests

Unit: a 3 × 3 workshop at each orientation and turn draws its nine pieces in place; a door draws open while a creature stands in it; a planned building is half-opaque; a building with no art draws its glyph fallback. Golden `iso-workshops` (the reference fortress's workshop row) and `iso-gate` (doors, bridge, lever, traps).

## Gates

lint, typecheck, docs:check; the unit test and the two goldens; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Scope.** The work was given `layers/buildings.ts` and its tests only, so `render/sprites/art/buildings-base.ts` was not written. The scaffold is drawn by the layer as lines (four poles at the diamond's corners, two rails round them and a brace across each near side, in `brown` a step dark, the far side a step darker), and the layer draws `building:scaffold` instead wherever an art module defines it (T-NEW-art-scaffold). The generic crate is not needed: a building with no art draws its glyph on its plinth, as the chain already does (tested).
- **Pieces.** A sprite with a `'0,0'` animation holds pieces. The tile's view offset in the footprint (from the footprint's corners under the turn) and the footprint's quarter turn on screen (the view direction of the drawing's +x after the orientation, clockwise as `patternCell` turns, and the camera's turn) pick the piece: quarter turn 0 is facing 0, 2 is facing 3 (named by the view offset), 1 is facing 2 and 3 is facing 1 (the mirrors, showing at view (u, v) the drawn piece (v, u)). Of the two mirrors of a quarter turn, the one that keeps the drawing's depth axis is taken, so the tall back row of a workshop stands where the real turn puts it (in front after a quarter turn one way, behind the other way). Tested: nine distinct pieces per tile set at every orientation and turn, the trade depot's floor whole across every cut at four turns, and the mirrored facings pixel for pixel the drawn ones flipped.
- **Passes.** A built building whose picture changes with no event is drawn in the moving pass, every frame: a door (a creature opens it; `doorOpen` reads the creatures on it), a cage (its occupant), the hearth (its pulse), a picture whose animation has more than one frame (the candle stand, the lantern, the beehive, the rune circle), and every piece of a workshop whose sprite has a working loop (all nine, so its pieces keep painter's order among themselves and with the creatures). Everything else, and every planned, constructing and ruined building, is in the static pass, cached with its chunk. The layer's own dirty rule marks the chunks for `MechanismToggled`, the trap events (`TrapTriggered`, `TrapSpent`, `TrapJammed`, `TrapRearmed`), `JobClaimed` of a `build` job (planned to under construction has no event of its own) and the charge events (`ChargePacked`, `ChargeDrowned`, `ChargeMisfired`).
- **Working loop.** `'<u>,<v>/work'` while `SceneLayers.working` holds for the building and the piece has the loop, on the presentation clock; the still piece otherwise. Reduced motion shows its first frame.
- **Facings.** One-tile pictures face the quarter turn (front toward +u at 0). A door and a floodgate take facing 0 between walls at ±v and 1 between walls at ±u (both the front drawing); with neither, the parity of the quarter turn. A bridge faces its quarter turn.
- **States.** The animation is the scene's state (`open`, `raised`, `on`, `sprung`, …), `locked` for a locked door; the atlas shows `idle` for a state the sprite lacks. A cage with an occupant draws `back`, the occupant's `creature:<id>` idle in its species' colour, then `front`; an empty cage `idle`. A ruin's unowned armed trap gets a one-pixel `red` diamond ring inside its tile.
- **Stages.** Planned: the frame tinted `text_dim` (dimmed by the tile's light) at opacity 0.5, never an occluder. Constructing: the scaffold. Wreck: the picture with one more lighting step.
- **The hearth's glow** is a filled `hearth_orange` diamond two tiles across under it, at opacity 0.2 and 0.34 on the two phases of the 1000 ms clock (unmeasured, set by eye).
- **Occluders.** A static picture is an occluder when its frame's opaque pixels rise at least `OCCLUDER_RISE_PX` (4) above the top corner of its tile's diamond, measured once per frame from the atlas; a plate, an armed trap and a lowered bridge are not, so they never cover a creature in front of them (T-942's occluder follow-up covers the rest).
- **Charges.** A charge on a tile that is not a wall is drawn on it; a charge on a wall is drawn, as `item:<id>`, on the floor of the tile in front of the wall's face the camera sees (the face toward a tile's −u or −v neighbour), 0.3 of a tile toward the face. A face seen from no floor is not drawn, as the face itself is not. A charge taken up by `UndoDesignation` names its face in no event, so its picture stays until the chunk is drawn again (T-NEW-iso-charge-taken-up).
- **Golden.** One golden, `iso/buildings` (`test/golden/iso/buildings.test.ts`, `buildings.json`): the reference fortress's workshop row at turns 0 to 3 and its gate (a door between walls, four cage traps, a lever, a drawbridge) at turns 0 and 2, zoom 2. T-935's `iso-surface` moves, because the played fixture's workshops and wagon stand in its first view: it needs `npm run golden:update -- iso-surface` at the merge (that file was outside this work's scope). `iso-halls` and every file under `test/golden/render/` are unchanged.
- **Spec.** 23 › Buildings already says all of this; no edit.
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/golden/iso` and `test/golden/render` locally (297 passed, iso-surface failed as above). CI run 48091319289: checks green, e2e 49 passed, unit shards 2 to 4 green, shard 1 green but for iso-surface. Screenshots of the reference fortress (its workshop row at four turns, its gate, its beds and statues), every stage and state placed on it (planned, under construction, a wreck, the hearth at both pulse phases, a cage with a wolf, a lever on, lights, furniture at four orientations) at turns 0 and 1, and the played fortress's workshops at work, looked at.
