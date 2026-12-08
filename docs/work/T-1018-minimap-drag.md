# T-1018 — Graphics: a drag on the minimap moves the view with it

**Source:** [T-963's work file](../archive/tasks/T-963-gui-minimap-gauge.md) · **Size:** S · **Needs:** T-963 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-963's minimap centres the view on a click. A press held and dragged over it does nothing more: the view jumps once, at the press. Strategy games let the player sweep the view across the minimap, and the arrows already do the same move a step at a time, so it adds no action that only the mouse has.

## What to do

- While a left press that started on the minimap's picture is held, each pointer move centres the view on the tile under it (cut to the picture's edge), on the same level; the release ends it. The map under the box is still never pressed.
- 24 › The minimap and the level gauge: a sentence for the drag.

## Tests

Unit: a press on the picture then two moves centre the view on the tile under each; a move after the release does nothing.
