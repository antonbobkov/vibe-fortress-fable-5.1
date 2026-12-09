# T-1015 — Graphics: a see-through red edge for the alert moment

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-962's work file](T-962-gui-alert-moment.md) · **Size:** S · **Needs:** T-962 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

While the hearth alert stands or a raid is on the map, the map view's edges go red (24 § Graphical interface › The alert moment). T-962 drew them by the cell route: the outer ring of map cells is written as `░` in `danger` on `ghost_bad`, an opaque frame one cell wide that hides the map's outermost tiles. The mock (`docs/mockups/graphical-ui/siege-after.png`) has a red vignette that fades inward over the map, which neither the cell grid nor any `UiMark` can draw: every mark is opaque, and the map painter has no screen-space wash.

## What to do

Give the graphics frame a way to wash the map's pixels (a `UiMark` kind the graphical painter draws translucent over the map's hole cells, or an option on the map painter's frame), draw the alert edge with it as a red gradient a few cells deep, and drop the ring of `░` cells. Reduced motion keeps it still.

## Tests

The picture golden `iso/gui-alert` moves, predicted; glyph mode unchanged.

## Decisions (made while building it)

- **A `vignette` UiMark**, `{ rect, tone, depth }`, recorded by the banner's `drawEdges` over the map rect (tone `danger`, depth `GUI_ALERT_EDGE_CELLS` = 4 cells) in place of the ring of `░` cells. The painter draws nothing for it among the cells; `GraphicalUiPainter.underlay(marks, cellPx)` washes it over the map's picture, called by `app/game.ts` right after the map painter and before the minimap's picture, so the minimap, the banner, the cards, the tags and dialogs all draw over it and none is tinted.
- **The wash:** four ramp canvases (one per edge, `depth` px long, built once per colour and depth) stretched along the edges: alpha `GUI_ALERT_EDGE_ALPHA` (0.6) at the edge falling as the square of the distance to 0 at `depth`; the corners, where two ramps cross, are redder. Look numbers in `theme.ts` beside the bevel and the stone, not tuning constants.
- **Still.** It does not pulse, so Reduced motion has nothing to stop; the raiders' rings keep their beat.
- The banner keeps its one-cell inset (`inner`), so its layout and the tags' are unchanged.

## Expectations changed

`test/unit/ui/graphical/t962-gui-alert.test.ts`: "tints the map view's edges" asserted the ring cell's glyph left the hole and was `danger`; "tints them while the hearth alert stands" asserted the corner cell's glyph changed. Both were exactly the cell route this task replaces; they now assert the `vignette` mark over the map rect and that the edge cell stays a hole.

## Goldens

`iso/gui-alert` moves, predicted: the red ring of cells is gone (that golden zeroes the map's hole cells, so the wash, which lies on the map's picture, is not in it).
