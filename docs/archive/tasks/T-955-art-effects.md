# T-955 — Art: spells, combat effects, skeletons and weather

**Closed:** 2026-12-08, in 8c71ca04.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the spells and combat effects (about 140 frames) and the weather sprites. Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The nine spells (cast 4, flight 4 for the four that fly, impact 6), swing arcs by weapon class, hit flashes, blood stains, skeletons per body plan, rain, snow, the storm flash and the fog, heat and frost veils.
- Register every picture with `defineSprite` under its key (`fx:<id>`, `skeleton:<plan>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/effects.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-effects.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **Drawn in colour.** Every effect is `tint: 'none'`: light carries its own colour, and the atlas's tint multiplies the whole frame, which would grey a fireball. The one exception is the sling stone in flight, drawn in greys and tinted by its stone (`tint: 'material'`). Skeletons are drawn in bone (a crawler's husk and an amorphous crust in their own pale colours), as the glyph mode draws a skeleton in `bone_white`.
- **Keys and animations** (all exported from `art/effects.ts` with helpers, for T-943 and T-938):
  - `fx:ammo/<ammo id>` (arrow, bolt, sling_stone): `fly` 16 frames, frame k pointing k × 22.5° clockwise from the screen's right; `flightFrame(dx, dy)` picks it from the screen velocity. The anchor is the missile's centre. Not `fx:<ammo id>`, so an ammunition id can never meet a spell id.
  - `fx:<spell id>`, all nine: `cast` 4, `impact` 6; the four that fly (emberbolt, emberbolt_brimstone, firebloom, frostbind) also `fly` 4 (the orb flickering, round, so it needs no direction) and `trail` 4 (sparks, brightest first: the layer draws frame k at the k-th point behind the orb, the mock's trail). 56 × 64 at (28, 44); Firebloom 112 × 100 at (56, 62), its impact covering the 3 × 3 it burns.
  - `fx:swing/<class>`: `swing` 3, two drawn facings (+u and −v), for the melee classes axe, dagger, hammer, mace, pick, spear, staff, sword, and natural `bite`, `claw` (any other cut), `gore` (a thrust) and `blow` (anything else, and a ranged weapon used in melee); `swingKey(weaponClass, attack)`.
  - `fx:hit` `flash` 3; `fx:blood/0…2` `stain` 1 (`bloodStainKey(tile hash)`); `fx:blood/spray` `spray` 4.
  - `skeleton:<plan>` for the seven body plans, one frame, one facing, lying head left.
  - Weather (`WEATHER_FX` by `weatherStates` row): `fx:weather/rain` (`fall` 1, `splash` 3), `fx:weather/snow` (`fall` 4), `fx:weather/storm` (`strike` 4, a lightning stroke onto a tile; the white flash of the outdoors is the layer's fill, no sprite), and per-tile veils `fx:veil/fog` (`drift` 4), `fx:veil/heat` (`shimmer` 4), `fx:veil/frost` (`rime` 2). Clear and overcast draw nothing.
  - `fx:blast` and `fx:blast/rune`: `burst` 6, at a charge's face (a keg or a cask of oil; a burst rune in cyan). Not in the task's list; drawn because a blast is the loudest thing the map shows and nothing else draws it.
- **The mock mapped onto the game's spells.** The mock's fireball (trail, burst, scorch) is Emberbolt, and in sulphur yellow-green with more smoke the brimstone Emberbolt; its burst spread over the 3 × 3 in ruby is Firebloom; its frost bolt is Frostbind (an ice shard, shards, rime at the feet); its chain lightning is Daze's stroke onto the head (then stars) and the storm's stroke; the hexer's hex (violet with a sickly core) is Dread, the spell hexers carry; its magic missiles are the motes every cast spirals up to the caster's hand. Mend (green motes and a glint), Ward (a cyan dome) and Call (a gold pillar where the summon stands) are new. Nothing is copied from any other game.
- **Style.** Lights are hard bands (core, hot, mid) with a dithered rim, not gradients; rings and arcs on the floor are ellipses at the floor diamond's 3 : 4; solid things (arrows, bolts, stones, bones) are outlined one pixel dark and bones lit on top and shaded at 0.8 and 0.6 below. Whole pixels; every variation is `hash01`.
- **Not here.** Fire, smoke and mist on burning or misty tiles are T-938's (`art/fluids.ts`, its task file). T-938's file also lists "drops, flakes" for rain and snow: this batch draws them, under the keys above, and T-938 should use them instead of drawing its own (follow-up).
- **Spec.** 23 › Projectiles and effects now says a melee blow draws its swing arc, blood sprays at a hit, a flying spell trails sparks, and a blast flashes and throws fire, smoke and stone. Nothing else changed.
- **Sheet.** `npm run sprites:sheet -- fx:`: 37 sprites, 572 frames shown; with `skeleton:` 44 sprites and 404 atlas frames on 2 pages. The four tables' coverage does not move (no row of them is this batch's).
