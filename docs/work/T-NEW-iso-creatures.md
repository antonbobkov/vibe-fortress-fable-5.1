# T-NEW — Creatures on the graphical map: facings, animations, states and the step slide

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3. Owns `layers/creatures.ts`; parallel with the other layer tasks.

## Why

Dwarves, animals and monsters in graphics mode, their state readable without colour alone ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Creatures, Draw order).

## What to do

- `layers/creatures.ts`: each scene creature by `creature:<id>` and its chain; the facing from its last step (a presentation memory of each creature's last tile, dropped when the creature leaves the view or dies); the animations idle, walk, attack (on the `AttackResolved` events the painter receives), hurt, asleep, lying; the state ring and marks of 23 › Creatures; the ward shimmer, the glow, the attack flash; up to three on a tile side by side and the cycling of the rest; stealth.
- The step slide over `ISO_STEP_TWEEN_MS`, off with Reduced motion.
- The occluder re-draw of 23 › Draw order for moving pictures, and the sprite boxes the iso `MapView`'s `creatureAt` picks from.
- Dwarves are drawn by `creature:dwarf` with the appearance of `appearanceOf(name)` and the gear layers' hook (`gear:<item id>` keys over the body, drawn when they exist); the body plans' shared pictures (`body:<plan>`: a generic quadruped, a robed humanoid, a crawler, a serpent, a bird, a fish, a blob) in `render/sprites/art/creatures-base.ts`, which every species without its own art draws as.

## Files

Owns: `src/render/iso/layers/creatures.ts`, `src/render/sprites/art/creatures-base.ts`.

## Spec

Written: 23 › Creatures.

## Tests

Unit: a creature stepping east faces east at every turn; three creatures on a tile are drawn side by side in rank order and a fourth cycles in; a stealthed hostile is not drawn; the slide reaches the tile in `ISO_STEP_TWEEN_MS`; a dwarf behind a wall is covered by it; `creatureAt` on a dwarf's head standing over the tile behind returns the dwarf. Golden `iso-raid` (the raid fixture of T-921's demo or the played fixture's first raid).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
