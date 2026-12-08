# T-1015 — Graphics: a see-through red edge for the alert moment

**Source:** [T-962's work file](../archive/tasks/T-962-gui-alert-moment.md) · **Size:** S · **Needs:** T-962 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

While the hearth alert stands or a raid is on the map, the map view's edges go red (24 § Graphical interface › The alert moment). T-962 drew them by the cell route: the outer ring of map cells is written as `░` in `danger` on `ghost_bad`, an opaque frame one cell wide that hides the map's outermost tiles. The mock (`docs/mockups/graphical-ui/siege-after.png`) has a red vignette that fades inward over the map, which neither the cell grid nor any `UiMark` can draw: every mark is opaque, and the map painter has no screen-space wash.

## What to do

Give the graphics frame a way to wash the map's pixels (a `UiMark` kind the graphical painter draws translucent over the map's hole cells, or an option on the map painter's frame), draw the alert edge with it as a red gradient a few cells deep, and drop the ring of `░` cells. Reduced motion keeps it still.

## Tests

The picture golden `iso/gui-alert` moves, predicted; glyph mode unchanged.
