# T-951 — Art: the dwarf body and the humanoids

**Closed:** 2026-12-08, in d91ca7da.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** T-931, T-930 · **Status:** open

Phase 3b, art. Owns one art file and nothing else; parallel with every other art batch and layer task.

## Why

T-921's inventory (`docs/mockups/isometric/ASSETS.md` on `origin/t921d-iso-assets`) counts about 660 assets and 4,600 frames for a fully graphical Deepholm. This batch draws the 20 humanoid species and the dwarf body (about 700 frames). Until it lands, these rows draw by their kind's shared sprite or their glyph ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › The sprite atlas).

## What to do

- The dwarf body (two builds, adult and child) with six hair and beard styles and skin and clothing chosen by `appearanceOf`, at the twelve frames per facing of `ASSETS.md`, drawn so the gear layers sit on it.
- The other humanoids: human, elf, hillfolk bandit, the nine gloams (with their kit drawn in), trollkin, troll, the restless dead, the wardens, the stalkers, the deep shade, the wildwood bearer, by one humanoid rig re-skinned and resized.
- Register every picture with `defineSprite` under its key (`creature:<id>`, `dwarf:<part>/<style>`); the chains' other shared keys (`body:`, `plant-kind:`, `building:scaffold`, `item:generic`) belong to the map layer tasks' base files, and a key defined twice fails the atlas build. Draw in neutral greys where it takes its material's colour (`tint: 'material'`), with its facings and animations as `ASSETS.md` § Assumptions counts them. Reuse T-921's code-drawn art (`test/mockups/isometric/sprites.ts`, `assets.ts` on that branch) where it exists, ported to the steep basis.
- Draw in the classic style the owner chose: lit tops, shaded sides at 0.8 and 0.6, a one-pixel dark outline on things that stand, whole pixels, no smoothing.

## Files

Owns: `src/render/sprites/art/creatures-humanoid.ts` only.

## Spec

None changes, unless a row's picture needs a rule 23 does not have; then write it into 23 › Graphical mode.

## Tests

`test/unit/render/sprites/art/t-new-art-creatures-humanoid.test.ts`: every key the batch defines resolves to its own art, builds and draws inside its frame; every row of the batch's tables has art of its own (the coverage count of `sprites:sheet`). The sheet looked at, frame by frame.

## Gates

lint, typecheck, docs:check; the batch's unit test (every key it defines resolves, builds and draws inside its frame; coverage counted); every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); the batch's `npm run sprites:sheet` sheet looked at frame by frame and named in the hand-back (`out/` is not tracked). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **One rig, painted by role.** Every humanoid is one rig (legs, torso, two arms, head) posed per frame and painted as roles (skin, shirt, boot, hair, metal, glow …) with a light level per pixel; a species' palette turns roles into colours. A species adds its look in three passes: `behind` (a cloak or pack seen past the body), `front` (hair, hood, armour) and `kit` (held things, not drawn when lying: a fallen creature has dropped them). Sizes are the rig's proportions, from the dwarf child (10 px) to the vault warden (26 px).
- **Animations and facings.** `idle` 2, `walk` 4, `attack` 3 (wind-up, blow, recovery), `hurt` 1, `lying` 1 and `asleep` 1, in the front (0) and back (3) drawings (24 drawn frames a key), as `ASSETS.md` counts them. `lying` and `asleep` are the standing frame, eyes closed, turned a quarter onto the ground (head left) by `lieDown`, exported so the gear layers lie down with the body. The sleeping `z` and the state rings are the creatures layer's, not the sprite's.
- **Frame sizes are measured.** Each key's frame is the union of its frames' pixels, outline and shadow, plus one clear pixel round the edge, measured at import on the figures alone (about 130 ms for the batch, about 220 ms with the atlas draw: in proportion to the 1.5 s atlas budget for 15% of the frames). Every layer of a dwarf build shares one frame and anchor (`DWARF_FRAME`), measured over every hair and beard style.
- **The dwarf is layers, tinted.** `dwarf:body/<adult|child>` (skin and face), `dwarf:clothes/<adult|child>` (tunic white, sleeves 0.9, trousers 0.55, boots 0.3, belt 0.24), `dwarf:beard/<style>` (adults only) and `dwarf:hair/<style>`, `dwarf:child-hair/<style>`, all `tint: 'material'` in neutral greys. `dwarfLayers(appearance, child)` gives the keys bottom first with their colours: skin from `DWARF_SKINS[skin]`, clothing from `DWARF_CLOTHES[clothing]`, hair from `dwarfHairColor` (`appearanceOf` has no hair colour; it is picked from the hair, beard and skin indices, so the portrait can use the same). The art draws 6 hair styles (bald, crop, long, bun, braids, flattop), 6 beards (short, full, long, forked, braided, chops), 4 skins and 6 clothes: `APPEARANCE_CHOICES` unchanged, and the module throws if they ever differ.
- **For the gear batch (T-953).** Draw order: body, clothes, worn armour, beard, hair, helm, held weapon. `humanoidPose(build, anim, frame, facing)` gives the head, torso, legs, both hands (the weapon hand on the screen's right in both drawings) and the held weapon's angle in a frame of `DWARF_FRAME`; a gear frame on the same anchor stacks on the body. The body layer carries the outline of body and clothes and the shadow; a hair or beard layer outlines only where it reaches past the body.
- **`creature:dwarf`** is drawn too: the default dwarf, all layers coloured (`tint: 'none'`), for wherever a dwarf is drawn without composing its layers.
- **Other species are drawn in colour** (`tint: 'none'`), their colours written in the art near their palette rows' (the gloams' yellow eyes in a dark hood, the hollow stalker's violet, the vault warden's ward violet). The gloams share one hooded rig with kit drawn in: the warrior's sword and shield, the archer's bow and quiver, the captain's horned helm, mail, cape, shield and axe, the hexer's robe and glowing staff, the blaster's bomb and bandolier, the driver's whip and chain, the picklock's pick and lantern, the sapper's shovel and cap, the snatcher's sack. Human: cap and satchel; elf: long hair, pointed ears, circlet, cloak; wildwood bearer: a wicker pack; hillfolk bandit: hood, mantle, red kerchief, club; troll: tusks, loincloth, club; trollkin: spiked crest, iron shoulder plates, bone necklace, big fists; restless dead: skull face, ribs through rags, arms held out; stone warden: boulder shoulders, cracks, a glowing chest rune; vault warden: visored helm, pauldrons, rune lines, glaive; blind stalker: eyeless, mottled, a mouth of teeth, claws; hollow stalker: three eyes, pulsing veins, long claws; deep shade: a hood with a void face and drifting tatters for legs.
- **Style.** Whole pixels; a piece's left half lit, its right half at 0.8 and its far edge at 0.6, the weapon arm at 0.75; a one-pixel dark outline; a flattened shadow whose proportions come from the basis's floor diamond (0.75 high per wide, halved). No art was copied from or imitates any other game; the mock's dwarf and gloam looks (T-921) were the reference.
- **Spec.** 23 › Creatures already says all of this; no spec change.
- **Tests.** `test/unit/render/sprites/art/t-951-art-creatures-humanoid.test.ts`: every humanoid row resolves to its own art (22 of 22, and the creature coverage count); every key builds 24 frames at its size, each non-empty with a clear edge and no missing colour; the dwarf layers stack at one anchor from `appearanceOf`; the hands stay in the frame; the build is deterministic.
