# T-952 — Art: crawlers, serpents, the bird, the fish and the Hollow Maw

**Closed:** 2026-12-08, in d610ed1e.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 13 species of the other body plans (about 320 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The crawler rig (cave crab, cave crawler, giant cave spider, glow beetle, hollow crawler, wisp), the serpent rig (crocodile, ember newt, giant lizard, magma wyrm), the chicken, the blind fish and the Hollow Maw, with the frames of `ASSETS.md`.
- Register every picture with `defineSprite` under its key (`creature:<id>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/creatures-other.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-creatures-other.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **13 species.** `creatures.json` has 13 rows whose plan is neither `humanoid` nor `quadruped`: 6 crawlers (cave crab, cave crawler, giant cave spider, glow beetle, hollow crawler, wisp), 4 serpents (crocodile, ember newt, giant lizard, magma wyrm), the chicken (`bird`), the blind fish (`fish`) and the Hollow Maw (`amorphous`). Every one has art of its own: creature coverage goes up by 13 own.
- **A small lit model per frame, not a profile template.** These bodies are wide and low and the camera sees them mostly from above, so each frame is built as ellipsoids and limbs in the creature's own space (forward, the side toward the viewer, up), posed for its animation and frame, and cast onto whole pixels by the steep orthographic view of the object basis (a thing's true height at the camera's pitch), with a depth buffer. The body is turned 20° off its walking diagonal toward the profile the quadrupeds and humanoids are drawn in: forward 20° below the screen's right in the front drawing (facing 0), 20° above it in the back drawing (facing 3), the rump and the far flank seen in the back drawing. Facings 1 and 2 are the atlas's mirrors.
- **Classic light from the normal.** A surface that faces up (normal's up share ≥ 0.66) at 1; otherwise the +v side (the front drawing's near flank, the back drawing's rump) at 0.8 and the +u side (the face end in front, the near flank behind) at 0.6; an underside at 0.45. A part behind a nearer part is darkened to 0.65 along their seam, so plates, legs and segments read. Thin legs, antennae and palps are one-pixel lines at their own light. Then the core's one-pixel dark outline and a soft shadow (black at 0.28) on empty ground pixels, as the quadrupeds draw it.
- **Species tint, greys only** (`tint: 'species'`), as the quadruped batch: the brightest pixel is white, the species' colour exactly. Glowing things are white parts on a body drawn darker: the spider's eight eyes, the beetle's tail, the newt's ember spots, the wyrm's flank cracks and fire breath, the hollow crawler's veins, the Maw's eyes and teeth, the wisp's core. Dark details (eyes, mouths, the Maw's throat) are low greys. A detail cannot take another colour: the chicken's comb is a grey and the giant cave spider and the cave crawler are shades of `hostile` red (their rows' colour), not the mock's purple.
- **Frames as the other creature batches.** Idle 2, walk 4, attack 3 (wind-up, blow, recovery), hurt 1, lying 1, asleep 1 in two drawn facings (24 drawn frames a key). Frame sizes are the quadrupeds' size classes from the row's `size` (tiny 24 × 20, small 34 × 26, medium 38 × 34, large 48 × 40, huge 60 × 48). The anchor (the tile's top centre, the model's ground origin) is placed per species at import so the union of every frame of both drawings sits centred in the frame with a clear pixel round it: a spider's or crab's legs reach toward the viewer, so the quadrupeds' feet-row anchor would clip them. The creatures layer reads `def.anchor` as for any sprite.
- **Scale.** Bodies are drawn at about the quadrupeds' scale for their size; the five tiniest (fish, chicken, newt, beetle, wisp) and the crab are drawn 1.15 to 1.4 times larger than life (`scale` in the table) so a 3-size fish still has pixels enough to read. Crocodile, lizard and wyrm lengths were cut until every frame fits its class (29, 22 and 29 px of body).
- **Poses.** Crawlers walk in an alternating gait with a one-pixel bob; lying, they are on their backs with their legs curled in the air; asleep, low with legs tucked, and the cave crawler rolls into a ball of plates. The crab carries its shell across its walk and scuttles sideways, claws and eyes toward the viewer in both drawings. Serpents walk with a sideways wave down the body and sprawled legs; lying on their side, belly shown; asleep, curled with the tail wrapped forward. The chicken's walk flaps its wings up on the strides between steps (the flying creature's flap) and bobs its head; asleep it sits with its head tucked; lying, on its side. The fish swims above the floor with a tail beat, lies belly up, and settles lower asleep. The wisp floats and bobs with a streaming tail, two dark eyes and orbiting sparks; it sinks to the ground dimmed when down. The Hollow Maw heaves (squash and stretch) as it moves, its mouth on the upper front ringed in teeth and gaping wide in the blow, a scatter of eyes round it shut asleep and dark when down, six tendrils reaching out on the ground and forward in the blow. Attacks: the spider rears, lunges and opens its fangs; the crab raises and snaps its big claw; the cave crawler rears its front plates and strikes with its clawed forelegs; the hollow crawler swings its scythes down; the chicken pecks the ground; the serpents raise the head and gape (teeth shown), the wyrm with a gout of fire; the beetle lifts its shell and flares its glow; the wisp darts forward bright; the fish gulps.
- **Speed.** The 13 sprites' 312 drawn frames build with the atlas in about 120 ms in Node.
- **Shared code.** The model, the camera and the poses are this file's own. The size classes are the quadruped batch's `QUADRUPED_CLASSES` and `quadrupedClass`, imported (`SIZE_CLASSES` and `sizeClass` name them for this batch), so one table gives every creature its frame; only the anchors differ.
- **Spec.** 23 › Creatures and › The sprite atlas already say all of this (a sprite's anchor is its own); no spec change.
- **Tests.** `test/unit/render/sprites/art/t-952-art-creatures-other.test.ts`: a build for each of the 13 rows in its row's size class; each key registered with the class's frame, an anchor inside it, two facings, `species` tint and the 12 frames; every frame of both drawings non-empty, inside its frame with a clear edge, in greys and the outline, the two drawings different; walk 4, idle 2 and attack 3 distinct pictures and hurt, lying and asleep each their own; every row resolves to its own art in the game's atlas; deterministic bytes.
- **The sheet.** `npm run sprites:sheet -- creature: --scale 2` shows the 13 keys beside the humanoid and quadruped batches' art.
