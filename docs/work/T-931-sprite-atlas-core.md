# T-931 — The sprite atlas: raster, keys, registry, tinting, glyph fallback and the sheet script

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** L · **Needs:** — · **Status:** open

Phase: foundation. New files only; runs in parallel with the other foundation tasks. Every art batch builds on it.

## Why

Every picture of the graphical mode is drawn by code at startup, keyed by content id, coloured from the content's colours and falling back to the row's glyph ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › The sprite atlas; [graphical-mode.md](../01-architecture/graphical-mode.md) § The sprite atlas). T-921's mock drew its art into RGBA rasters in Node (`test/mockups/isometric/raster.ts`, `iso.ts`, `sprites.ts`, `interactive/atlas.ts` on `origin/t921d-iso-assets`); this task makes that a module of the game.

## What to do

In `src/render/sprites/` (new):

- `raster.ts`: an RGBA buffer with the mock's primitives: the axis-aligned box in the steep basis with its three lit faces (top 1, +v 0.8, +u 0.6), a cut top (dark, hatched, faintly tinted), outlines (a one-pixel dark outline round a sprite), ordered dithering, and `shade`. Ported from the mock, with the steep basis fixed.
- `keys.ts`: the `SpriteKey` grammar of 23 § The sprite atlas and its fallback chains: `creature:<id>` → `body:<body plan>` → glyph; `item:<id>` → `item-cat:<category path, longest first>` → `item:generic` → glyph; `building:<id>` → `building-tag:<function tag>` → glyph; `plant:<id>` → `plant-kind:<kind>` → glyph; `tile:<kind>/<finish>` and `fx:`, `icon:`, `portrait:` keys without a chain. Reading the registry's tables for the body plan, category, tags and kind.
- `registry.ts`: `SpriteDef` and `defineSprite` as graphical-mode.md gives them; a duplicate key throws.
- `atlas.ts`: `SpriteAtlas.build`: draws every registered frame (every facing and animation frame) once into RGBA pages of `SPRITE_PAGE_PX` square, a shelf packer; `resolve(key)` (cached), `frame(sprite, anim, tMs, facing)` (a mirrored facing is the drawn one flipped, frame by `ISO_FRAME_MS`), and the page canvases for the canvas backend through a `CanvasFactory`. The build reports its time and its bytes.
- `tint.ts`: material tinting: a `tint: 'material'` sprite is drawn in neutral greys; a frame is coloured by multiplying with the palette colour, kept per (frame, colour) in an LRU of `SPRITE_TINT_CACHE`. The canvas backend uses it; the raster backend tints per pixel.
- `glyph-fallback.ts`: a sprite for any glyph and colour: the glyph's font mask (`render/font-masks.ts`) drawn upright at 1× on a small dark plinth diamond with a one-pixel outline, in the row's colour, so content with no art reads at once.
- `appearance.ts`: `appearanceOf(name, species)`: hair, beard, skin and clothing indices hashed from the name (the portrait and the map sprite share it). A pure hash; no random stream.
- **The sheet script.** `npm run sprites:sheet -- <key prefix>` writes a contact sheet PNG of every sprite under the prefix, every facing and frame, with its key, to `out/sprites/` (through `encodePng` of `app/screenshot.ts`), and prints the coverage: rows of the four main tables with art of their own, shared, generic, glyph.

Constants, inserted directly after `ATLAS_COLOR_CACHE` in `src/render/constants.ts` under a `// Graphical mode: sprites` heading: `SPRITE_PAGE_PX` 1024, `SPRITE_TINT_CACHE` 512, `ISO_FRAME_MS` 125 (23 § Tuning constants).

## Files

Owns: `src/render/sprites/{raster,keys,registry,atlas,tint,glyph-fallback,appearance}.ts`, `scripts/sprites-sheet.mjs`, the `sprites:sheet` line of `package.json`, the sprites block of `src/render/constants.ts`. Art itself is not this task's: register two or three test sprites in the tests only.

## Spec

Written: 23 § Graphical mode › The sprite atlas, Materials, Fallback, Animation and facings; § Tuning constants. Edit only where the code must differ.

## Tests

`test/unit/render/sprites/`: each fallback chain on real content (a species with no art resolves to its body plan, then the glyph; an item to its category; a building to its tag); a duplicate key throws; packing places every frame inside a page with no overlap; a mirrored facing is the drawn one flipped; tinting a grey pixel by a colour gives the colour; the glyph fallback draws the glyph's mask; `appearanceOf` is stable for a name and spreads over its choices; the atlas build of the test sprites is deterministic (the same bytes twice).

## Gates

lint, typecheck, docs:check, the new unit tests, the sheet script run once with its PNG looked at; every golden byte-identical. No sweep.

## Decisions (made in the work)

- **Facings.** Facing 0 is +u (the lower right), 1 is +v, 2 is −u, 3 is −v. A mirror of +u is +v, so the two drawn facings of a `facings: 2` sprite are a front (0, +u) and a back (3, −v), and 1 and 2 are their mirrors. With `facings: 1` the one drawing faces right and the facings to the left (1, 2) mirror it. graphical-mode.md's "drawn facing +u and +v" cannot be right, because those two are mirrors of each other. 23 ("two drawn and two mirrored") holds as it is. The doc fix is T-NEW-graphical-mode-doc-atlas.
- **Tinting is a plain multiply.** Each channel × the colour's channel / 255, so white takes the colour exactly and a face lit at 0.8 or 0.6 comes out as `lit(face, colour)`. Art draws its brightest material pixel in white; nothing can be brighter than the material's colour. No new constant.
- **Keys.** A namespace is any lower-case word (hyphens allowed), so the art batches' own part keys (`dwarf:<part>/<style>`, `gear:<item id>`, `skeleton:<plan>`) register without a change here. Only `creature:`, `item:`, `building:` and `plant:` have chains. A building's chain goes through every function tag in its row's order. Its glyph is the row's glyph, else the middle cell of its workshop pattern, else `?`. An item's or building's fallback carries no colour of its own (`fg: null`): the caller colours it by the material, as the glyph mode does. A row that names a colour carries it.
- **`SpriteAtlas.build(registry, palette, factory | null, { masks, sprites?, pagePx? })`.** The glyph fallback needs the glyph set's masks: the browser passes the glyph atlas's `glyphMasks()`, and Node passes `fontGlyphMasks`. With a null factory (Node, tests) there are no page canvases. `stats` gives ms, bytes, frames and pages. `pixels(ref)` gives a frame as it is shown, for the raster backend. `tintSource(ref)` feeds a `TintCache`.
- **The draw context** carries `basis` (terrain, a level 10 px tall), `object` (things, 15 px) and `origin` (the tile corner's screen point in the frame) beside `facing`, `anim` and `frame`. The basis is `SpriteBasis` in `raster.ts`, the same six numbers as the iso projection's. The steep numbers (32, 24, 10, 15) are written once in `raster.ts` until the projection's `ISO_*` constants land; T-NEW-sprite-basis-from-projection derives them.
- **Glyph fallback frame.** 20 × 20 px. The plinth is the middle half of the tile, a fifth of a level tall, in grey 0x30. The 8 × 8 glyph is white with its own dark outline, its bottom row on the plinth's top centre, and the whole frame is outlined. Tinted, the glyph takes the colour and the plinth stays dark.
- **Appearance.** `APPEARANCE_CHOICES` (6 hair, 6 beards, 4 skins, 6 clothes, after the humanoid batch's six styles) lives in `appearance.ts` as the art's table, not a tuning constant. The humanoid batch changes it if it draws more. The hash is FNV-1a over `species\0name` with a salt for each part.
- **Constants.** The block after `ATLAS_COLOR_CACHE` holds 23's `SPRITE_PAGE_PX`, `SPRITE_TINT_CACHE` and `ISO_FRAME_MS` with their values. No other constant was added.
- **Sheet script.** `npm run sprites:sheet -- [prefix] [--scale N] [--out file] [--test-sprites]` loads every module under `src/render/sprites/art/`. It shows the registered keys under the prefix and the four tables' rows as they resolve, labelled `key -> via`, in every animation frame and facing. Material tints are shown in `gray`. `--test-sprites` adds the unit tests' three sprites, to look at the primitives. With no art yet, every one of the 351 rows (62 creatures, 171 items, 71 buildings, 47 plants) is its glyph. The atlas builds 111 glyph frames on one page (4 MB) in about 20 ms.
- **Spec.** 23 § Graphical mode › The sprite atlas and § Tuning constants already say what this code does, so 23 has no edits.
