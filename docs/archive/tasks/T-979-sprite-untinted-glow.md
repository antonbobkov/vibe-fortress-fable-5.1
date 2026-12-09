# T-979 — An untinted layer for a sprite's own light: fire, glow, magma, runes

**Closed:** 2026-12-08, in a2183beb.

**Source:** [T-946](T-946-art-workshops.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

A `tint: 'material'` sprite is multiplied by its material's colour as a whole (T-931's plain multiply). The workshops are drawn that way, so their fire, embers, magma and glowing runes are multiplied too: a granite forge's fire is a dull orange and a basalt one's nearly black. Fire is the soul of half the workshops, and the hearth and the lanterns will meet the same.

## What to do

- In the atlas core, let a sprite keep some pixels out of the tint: either a second, untinted frame drawn over the tinted one (`SpriteDef.glow?(r, ctx)`, packed beside the frame), or a reserved coverage value meaning "own colour". The canvas backend draws the tinted frame, then the glow frame; the raster backend the same per pixel.
- Move the workshops' flames, embers, magma, mouths and runes (`EMIT` in `src/render/sprites/art/workshops.ts`) to it.

## Files

`src/render/sprites/{registry,atlas,tint}.ts`, `src/render/sprites/art/workshops.ts`, the iso backends.

## Tests

A tinted sprite with a glow keeps the glow's colour under any material; the workshops' fire pixels are the same under granite and basalt.

## Decisions

- The glow layer is T-977's mechanism (see its decisions): a second frame packed beside the tinted one (`FrameRef.glow`), painted with `ctx.paint('glow')`, drawn after the frame and its accent, untinted and never darkened by the night.
- Workshops: every `EMIT` colour, and now the flames, the soft glows, the hot anvil's sparks and the runeforge's sparks (`glowing(c)` in the clusters too), go to the glow layer. `drawPiece` keeps a per-part `GlowMask` beside its scratch raster (set by a glowing pixel, cleared by a plain one at half coverage or more) and `composite` paints each marked pixel in the glow layer. A granite and a basalt forge now burn the same.
- Tests: `t977-sprite-colour.test.ts` (the forge's working piece: every glow pixel the same under granite, basalt and two steps of night; a ghost tints it).
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
