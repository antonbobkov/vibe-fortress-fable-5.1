# T-1206 — A panel opened by a key can leave the keyboard cursor outside the map view

**Source:** [T-1204](../archive/tasks/T-1204-panel-hides-centred-wagon.md) · **Size:** S · **Needs:** none · **Status:** open

## Why

Since T-1204 the view keeps its centre when a side panel opens, so the map view's left and right quarters leave the screen (before, the right part went under the panel). A panel opened by a key (`b`, `d`, `z`, `k`) with the keyboard cursor in those quarters leaves the cursor off the map view until the next arrow press scrolls it back (`CURSOR_SCROLL_MARGIN`). A click-opened panel already brings its tile into view (24 § Panels); a key-opened one does not move the view.

## What to do

When a panel opens with the map cursor shown and the cursor then lies outside the map view or within `CURSOR_SCROLL_MARGIN` of its edges, move the view as the cursor's own scroll does (`MapView.marginPan`), once, in both display modes.

## Tests

Unit: glyph and graphics, the cursor at the view's far left and far right, `b` pressed: the cursor is inside the map view, at least `CURSOR_SCROLL_MARGIN` from its edges.
