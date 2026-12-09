# T-1018 — Graphics: a drag on the minimap moves the view with it

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-963's work file](T-963-gui-minimap-gauge.md) · **Size:** S · **Needs:** T-963 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-963's minimap centres the view on a click. A press held and dragged over it does nothing more: the view jumps once, at the press. Strategy games let the player sweep the view across the minimap, and the arrows already do the same move a step at a time, so it adds no action that only the mouse has.

## What to do

- While a left press that started on the minimap's picture is held, each pointer move centres the view on the tile under it (cut to the picture's edge), on the same level; the release ends it. The map under the box is still never pressed.
- 24 › The minimap and the level gauge: a sentence for the drag.

## Tests

Unit: a press on the picture then two moves centre the view on the tile under each; a move after the release does nothing.

## Decisions (made while building it)

- `Minimap.click` starts a drag on a left press on the picture (not on the gauge or the frame); `Minimap.drag` (called first in the fortress's `pointerMove`) centres the view on the tile under the pointer, the pointer clamped to the picture's px box, on the view's level, through the same `centreOn` as the click; `Minimap.release` (first in `pointerUp`, left button) ends it and takes the release, so it is never a click on the map. The map under the box is never pressed: the press returned before the map saw it, and the moves return before the hover, the drags and the edge scroll.
- A press elsewhere, or a new press, clears a drag left by a release the canvas never saw.

## Tests

`t983-gui-interaction.test.ts` (T-1018): a press on the picture then moves centre on the tile under each, a move past the edge is cut to it, a move after the release does nothing, and a press on ▲ starts no drag.
