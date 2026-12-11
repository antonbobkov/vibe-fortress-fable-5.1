# T-1029 — The interface's sprite icons keep their accent and glow colours

**Closed:** 2026-12-08, in fb489cea.

**Source:** [T-977's work file](T-977-sprite-untinted-accents.md) · **Size:** S · **Needs:** T-977, T-979 · **Status:** open

## Why

T-977 and T-979 keep a picture's own colours (cloth, paint, fire, runes) in an accent and a glow layer apart from its material-tinted pixels, and the map draws them untinted. The interface's icons (`src/ui/graphical/painter.ts`'s `icon`, which Help's legend uses for buildings and items) take `atlas.pixels`, the whole picture, and tint all of it by the cell's colour when the sprite is not `tint: 'none'`. So the hearth, the candle stand, the lantern, the rune circle, the archery target, the beehive and the beds in the legend have their flames, runes and bedding coloured by the row's colour, where before T-977 the six were drawn in their own colours.

## What to do

In the UI painter's icon: tint the frame's own layer (`atlas.layerPixels`) by the cell colour, then draw its `accent` and `glow` layers over it untinted (the interface has no night), the same composition the iso backends make.

## Tests

The hearth's icon in a coloured cell keeps its flame pixels' colours; a plain material sprite's icon is unchanged; the gui picture goldens move only where such a sprite shows.

## Done

`GraphicalUiPainter.icon` tints `layerPixels` and draws accent and glow over it untinted. Gates: lint, typecheck, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (only `iso/gui-units` and `iso/gui-units-portraits` moved; `test/golden/render` byte-identical); CI run 48234303088 green, e2e: 55 passed.
