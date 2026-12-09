# T-977 — Material sprites with untinted accents

**Source:** [T-947's work file](../archive/tasks/T-947-art-furniture.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

Tinting multiplies a whole frame by the material's colour (T-931). A picture that is mostly its material but has a light or paint of its own cannot have both: T-947 drew the hearth, candle stand, lantern, rune circle, archery target and beehive in fixed colours (`tint: 'none'`), so a gold candle stand and a granite hearth look like any other, and kept the bed's blanket and pillow in greys that take the frame's wood colour.

## What to do

In the atlas core (`src/render/sprites/{registry,atlas,tint}.ts`): an optional second drawing of a sprite, untinted and drawn over the tinted one (or an accent mask), so a sprite can be material-coloured with flames, runes, paint or cloth of its own. Then switch the six rows above to `tint: 'material'` with their light as the accent.

## Tests

A sprite with an accent tinted by two colours differs only outside its accent pixels.

## Decisions

- **One mechanism with T-979: layers painted apart.** `SpriteDrawContext.paint('tinted' | 'accent' | 'glow')` (optional, `setPaint` helper) sets what the pixels drawn next are. The atlas draws a frame into a `LayeredRaster`: the tinted pixels, and an accent and a glow raster made on first use; a pixel drawn opaque in a lower layer clears the layers above it, a partial one fades them, so painter's order inside a picture still holds; the outline goes round every layer. The layers are packed beside the frame and named by `FrameRef.accent` / `FrameRef.glow`. Both backends draw the frame tinted, then the accent tinted by the light step alone (`SpriteOp.light`, white dimmed by the tile's steps), then the glow as it is. An op without `light` (a planned building's ghost, a mark's ghost, a wash) tints every layer with the rest, so ghosts stay one colour. `atlas.pixels` is the whole picture (the interface's icons, picking, the occluder rise); `atlas.layerPixels` one layer, what the backends tint.
- **The rows.** The hearth, candle stand, lantern, rune circle, archery target and beehive are `tint: 'material'`: their stone, metal or wood in greys; the logs, the candles' wax, the target's painted straw, the skep and bees in the accent; the fire, embers, flames, lit panes and runes in the glow. The bed's and stone bed's bedding and the pallet's blanket and pillow are an accent of fixed cloth colours (a red-brown blanket, a cream sheet).
- An accent is darkened at night with its tile; a glow is not (as 23 says of flames and magma).
- The interface still tints a sprite's whole picture by the icon colour (Help's legend): T-NEW-gui-icon-sprite-layers.
- 23 › The sprite atlas › Materials are tints and graphical-mode.md § Draw lists say it.
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
