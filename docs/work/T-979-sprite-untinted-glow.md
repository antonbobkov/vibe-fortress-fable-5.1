# T-979 — An untinted layer for a sprite's own light: fire, glow, magma, runes

**Source:** [T-946](../archive/tasks/T-946-art-workshops.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

A `tint: 'material'` sprite is multiplied by its material's colour as a whole (T-931's plain multiply). The workshops are drawn that way, so their fire, embers, magma and glowing runes are multiplied too: a granite forge's fire is a dull orange and a basalt one's nearly black. Fire is the soul of half the workshops, and the hearth and the lanterns will meet the same.

## What to do

- In the atlas core, let a sprite keep some pixels out of the tint: either a second, untinted frame drawn over the tinted one (`SpriteDef.glow?(r, ctx)`, packed beside the frame), or a reserved coverage value meaning "own colour". The canvas backend draws the tinted frame, then the glow frame; the raster backend the same per pixel.
- Move the workshops' flames, embers, magma, mouths and runes (`EMIT` in `src/render/sprites/art/workshops.ts`) to it.

## Files

`src/render/sprites/{registry,atlas,tint}.ts`, `src/render/sprites/art/workshops.ts`, the iso backends.

## Tests

A tinted sprite with a glow keeps the glow's colour under any material; the workshops' fire pixels are the same under granite and basalt.
