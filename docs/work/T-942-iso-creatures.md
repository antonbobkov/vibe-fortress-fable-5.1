# T-942 — Creatures on the graphical map: facings, animations, states and the step slide

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-935 · **Status:** open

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

## Decisions (as done)

- **Scope.** The layer file and its tests only (the orchestrator's brief). `creatures-base.ts` (`body:<plan>`) is not written: all 62 creature rows have art of their own, so no creature draws by its plan (T-NEW-art-body-plans). `ISO_STEP_TWEEN_MS` (150, 23's value) is defined and exported in `layers/creatures.ts` until `render/constants.ts` gains it (T-NEW-iso-step-tween-constant). The base is T-935's branch with T-951, T-950 (in it), T-953 and T-952 merged; the T-953 merge's conflict in 23 › Creatures is resolved as master resolved it.
- **Pictures.** A fortress dwarf (the scene's `Dwarf` rank) is `dwarfLayers(appearanceOf(name, species), child)` with `gearStack` of its `Equipment` items between them: body, clothes, `worn`, beard and hair, `helm`, `held`, each gear piece tinted by its item's material colour; a child draws no gear; a dwarf whose layers lack art draws `creature:dwarf`. A juvenile (`Tame.juvenileUntil` after now) draws `creature-young:<id>` in its species' `fg` while that sprite has the animation (idle, walk), else its species: 23 says so now. Every other creature draws `creature:<id>` through the atlas's chain.
- **Presentation memory without events.** Per renderer (a `WeakMap` on its `SceneLayers`): each creature's last tile, the world direction of its last step (the facing, turned to a view facing at draw time, a view diagonal taking its `u` side), when it stepped and when its run of steps began, the last 16 `lastEngagementTick` and wound count it was seen with. A changed engagement tick is a blow (attack, facing its `targetOf`); more wounds is a hit (hurt). So the layer reads blows from the readers, not from the `AttackResolved` events the painter receives: the renderer forwards events only to the layer cache and the scene, and the reader gives the same blows. A creature never seen stepping faces a way hashed from its id. A memory is dropped when its creature is not on a shown tile for a frame (it left the view or died); every creature of a tile is remembered, drawn or not, so one cycled out keeps its facing.
- **Frames.** The layer has no frame hook: a new presentation clock, a tile seen again or a lower level starts a frame (the moving pass visits each shown tile once a frame, levels bottom to top).
- **Animations.** Lying (unconscious) and asleep win; then hurt for its one frame after a new wound, attack for its three frames after a blow, walk while the last step is within one walk cycle (4 × `ISO_FRAME_MS`) and from the run's first step, else idle out of step with its neighbours (the id offsets the clock). The durations come from the rigs' frame counts (`HUMANOID_FRAMES`), not new constants. Reduced motion: no slide, idle/lying/asleep at frame 0. 23 › Creatures says this now.
- **Slide.** From the last tile's top centre to the tile's over `ISO_STEP_TWEEN_MS`, only for a step to a neighbour on the same level (a level change, a cage or a load is a jump), drawn with the tile's draw key, on whole pixels.
- **Side by side.** Slots in world px from the tile's top centre: one at the centre; two at (−5, +2) and (+5, −2); three at (0, +4), (−7, −1), (+7, −1); the first of the rank in front, drawn last. With more than three, the first two stay and the rest take the third place in turn by the scene's `cycle` (the 1000 ms clock).
- **Marks.** A ring (a filled diamond at 0.35 and its outline, 22 × 12, 16 × 9 when shared) in the state colour for a dwarf's state other than `normal`, `hostile` for a hostile and `trader_<civ>` for a `trader:<civ>` creature; none for tame and wild animals and normal dwarves. The wounded limp (a pixel down every other walking frame); a sleeper has a three-line `z` rising on the fast clock in `dwarf_asleep`; the attack flash washes the body's frames in `red` at 0.55, the ward in `ward_cyan` at 0.2 to 0.35 shimmering on the frame clock. A worn light's 3×3 is a diamond in `glow_core` or `glow_halo` at 0.3 on each tile of it.
- **Picking.** The layer keeps the boxes of the frame it last drew in world px, keyed by draw order (the tile's creature key plus the slot), with an opaque test over the body's frames: `creatureBoxes(scene)` and `creatureAtWorld(scene, wx, wy)`; T-936's iso `MapView.creatureAt` turns its screen px into world px and asks. graphical-mode.md § Map layers says so.
- **The occluder re-draw** is T-935's, in the renderer: a dwarf behind a wall is covered by it (tested). It covers too much: the renderer draws every occluder after all the level's moving pictures, so a block also covers a creature standing in front of it (a pillar between two dwarves takes the front one's head; `scratchpad/gfx/t942/occluder-bug.png`). The fix is in `renderer.ts` (T-NEW-iso-occluders-in-order).
- **The golden** is `test/golden/iso/creatures-raid` (its own test file and JSON, `npm run golden:update -- iso/creatures-raid`), not `iso-raid`: T-935's loop claims every `iso-*.json` and knows only its own setups. The played fixture at its load: a hillfolk bandit by the wagon among the dwarves (three to a tile at two places, two asleep), with two cows (one a calf), a goat, a dog, a chicken and a wild deer set down beside them; zoom 2, turns 0 and 1. `iso-surface` moves: its dwarves are drawn now, with the `need` rings of the fixture's state.
- **Seen.** Clothing items take their cloth's colour, so every dwarf wears the same pale tunic (T-NEW-dwarf-clothes-colour).
- **Gates run.** lint, typecheck, content:check, strings:check, interface:check; `npx vitest run test/unit/render test/golden test/unit/ui` (272 files, 1942 tests); every file under `test/golden/render/` and `iso-halls` unchanged; CI run 48079637685: e2e 49 passed, unit shards 2 to 4 green, shard 1 green but for the docs link test. docs:check (and that test) fail on one link only, in `docs/work/T-953-art-gear-layers.md` as `origin/t953-art-gear-layers` has it (it links as if archived); master archives that file, which fixes it, so this branch leaves it alone. Screenshots of the played fortress's raid and the reference fortress at work, at zoom 3 and 4, a filmstrip of a walking dwarf at 20 ticks a second, and the occluder problem, looked at.
