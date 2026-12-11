# T-1120 — Resizing the window moves the graphical view off the fortress

**Closed:** 2026-12-10, in eae1c3f6.

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

A player who resizes the window (snaps it to half the screen to read a guide, maximises it again) loses the place they were looking at in graphics mode. On the played fortress, centred on the wagon (49, 77) at 1280 × 800, the view's centre went to (59, 74) at 2560 × 1440, back at 1280 × 800 to (28, 82), and at 1024 × 640 to (21, 84): three resizes moved it 28 tiles, off the fortress onto the meadow. The level stayed.

The graphics camera follows the glyph camera's top-left tile (`IsoMapView`: `camX`, `camY` with the map rect in cells), and a resize changes the rect's cells and the zoom, so the glyph camera's corner, not the centre, is what is kept; each round trip loses the difference.

## What to do

Keep the view's centre tile across a resize in graphics mode (23 § Graphical mode › Camera: the centre is what the view keeps when the rect changes), and in glyph mode too if it has the same drift. Write the rule in 23.

## Tests

Unit (graphics): centre on a tile, resize 1280 × 800 → 2560 × 1440 → 1280 × 800 → 1024 × 640; `mapView.centre()` is the same tile after each.

## Decisions (made in the work)

- **Graphics:** `IsoViewSource.grid()` (the whole cell grid: columns, rows, cell size) tells a window resize or a change of Interface size from the sidebar: when it changes the view keeps its continuous centre (whatever `Auto` zoom it lands on) and writes the glyph camera back on the new grid; a change of the map rect alone keeps the picture against the top left, as before.
- **Glyphs** had the same drift (the camera kept its top-left tile), and a window wider than the map clamped the camera so the next resize lost the centre. A resize now moves `camX, camY` by half the change of the map view's cells, clamped on the new grid, and remembers the centre it meant while nothing else moves the camera, so a window maximised and restored comes back to the same place. Spec: 23 § Viewport and camera, § Graphical mode › Camera; `graphical-mode.md` § The camera.
