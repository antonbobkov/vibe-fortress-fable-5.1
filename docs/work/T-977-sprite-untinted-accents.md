# T-977 — Material sprites with untinted accents

**Source:** [T-947's work file](../archive/tasks/T-947-art-furniture.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

Tinting multiplies a whole frame by the material's colour (T-931). A picture that is mostly its material but has a light or paint of its own cannot have both: T-947 drew the hearth, candle stand, lantern, rune circle, archery target and beehive in fixed colours (`tint: 'none'`), so a gold candle stand and a granite hearth look like any other, and kept the bed's blanket and pillow in greys that take the frame's wood colour.

## What to do

In the atlas core (`src/render/sprites/{registry,atlas,tint}.ts`): an optional second drawing of a sprite, untinted and drawn over the tinted one (or an accent mask), so a sprite can be material-coloured with flames, runes, paint or cloth of its own. Then switch the six rows above to `tint: 'material'` with their light as the accent.

## Tests

A sprite with an accent tinted by two colours differs only outside its accent pixels.
