# T-953 — Art: armour and weapons worn and held by dwarves

**Closed:** 2026-12-08, in 0b55fb50.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-931, T-951 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 42 worn and held layers (about 730 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The 18 armour and 4 clothing layers worn over the dwarf body (helms, caps, mail, breastplates, scale, gambesons, jerkins, robes, bracers, gauntlets, greaves, leggings, boots, the scale skirt) per facing and frame, and the 20 weapons held (five frames each: idle, walk, three of attack), and ammunition in flight.
- The creatures layer draws a dwarf's layers in the order of 16's layers, so this batch only draws them.
- Register every picture with `defineSprite` under its key (`gear:<item id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/gear-layers.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-953-art-gear-layers.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **One key per row, on the adult body.** `gear:<item id>` for the 20 weapons, the 18 armour rows and the 4 clothing items (tunic, trousers, boots, cloak), all `tint: 'material'`, two drawn facings (front 0, back 3, mirrored by the atlas), and `gear:arrow`, `gear:bolt`, `gear:sling_stone` for ammunition in flight. A child draws no gear: the keys fit the adult build only (children are in no squad; their clothes are the `dwarf:clothes` layer).
- **Every layer has the body's twelve frames** (`HUMANOID_FRAMES`: idle 2, walk 4, attack 3, hurt 1, lying 1, asleep 1), not the five per weapon `ASSETS.md` counted, so the creatures layer draws every layer at the body's animation and frame and a weapon follows the walk and the hurt pose too. 45 keys, 1,014 drawn frames; the whole atlas still builds in about 150 ms.
- **Placed by `humanoidPose`, laid down by `lieDown`.** A frame is drawn from the pose's head, torso, legs, arm lines and hands, moved to the frame's anchor; lying and asleep are the standing frame turned by `lieDown` round the same anchor, so the worn pieces lie on the body and the weapon on the ground beside it (T-951 drops a species' kit when lying; a dwarf's gear is its own layer and stays). Each key's frame is measured at import as the union of its 24 frames plus a clear pixel, with its own anchor at the tile's top centre, so a pike's frame is larger than the body's and still stacks on it.
- **The body is read from the body's own sprites.** The gear module draws `dwarf:body/adult` and `dwarf:clothes/adult` once per pose (24 masks, cached) to know where the body is: a piece outlines only round its pixels that reach past the body (a helm's crown, a hem, a pauldron, a shield, a blade), and a piece seen behind the body (a cloak's edges from the front, a shield's back from behind) is drawn only where the body is not. Nothing more needed exporting from `creatures-humanoid.ts`.
- **Stack order** (`gearStack(items)`): `worn` (clothing under armour, as 16 puts clothing under padding; each from the legs up: legs, feet, body, arms, so a hem or a robe's skirt lies over the leg pieces and boots over trousers; the cloak, the `over` slot, outermost), then the beard and hair, then `helm` (helm, cap, circlet), then `held` (shield or buckler, then the weapon). The groups follow the armour table's slots, which the test holds to the content.
- **One tint, own hues for the second material.** A layer is greys at 0.88 (glints up to 1) coloured by its item's material; a haft, a stock, a grip, a bowstring and a fletching are drawn in a warm hue of their own, so they still read as wood or gut under any tint. The staff's stone and the robe's rune line are light greys, tinted with the rest; a glow is the effects' work.
- **Weapons.** Held in the weapon hand (the screen's right in both drawings) along the pose's angle; the hand's own pixel is left to the fist (or a gauntlet). Launchers aim rather than swing: a bow is drawn back with an arrow nocked on the wind-up and loosed on the blow, a crossbow is shouldered at rest and levelled to shoot, spanned and loaded until the blow, a sling hangs, whirls overhead and flings its cord. Shared shapes: the dagger, the short sword and the training sword are one blade at three lengths; the battle, great and training axes one head; the spear and pike one head on two hafts.
- **Ammunition in flight** points along the facing's diagonal (front: toward the screen's lower right; back: its upper right) and carries the half-level lift in the sprite, anchored at the tile's top centre; arrows and bolts are lines with no outline, the stone is outlined with a faint trail. 23 › Projectiles and effects says so.
- **Spec.** 23 › Creatures states the stacking order, that gear takes its item's material colour and lies with a fallen dwarf, and that a child draws no gear; 23 › Projectiles and effects that the lift is in the sprite.
- **Tests.** `test/unit/render/sprites/art/t-953-art-gear-layers.test.ts`: every weapon, armour, clothing and ammunition row has its own key (45); every frame builds at its size, non-empty, with a clear edge; every layer lies on the body in every frame of all four facings (worn pieces mostly on it and never more than 3 px from it, held ones touching it); a weapon is at the weapon hand in every standing frame and moves on the blow; the stack order and groups; the build is deterministic.
- **Sheets looked at** (`scratchpad/gfx/t953/`): `kits.png` (nine kits, front and back, all twelve frames), `kits-zoom-a.png` and `kits-zoom-b.png` (the same, enlarged, seven frames), `kits-turned.png` (the kits in all four facings), `layers-0.png` … `layers-3.png` (each layer alone on a plain dwarf), `ammo.png`, and the `npm run sprites:sheet -- gear:` sheet.
