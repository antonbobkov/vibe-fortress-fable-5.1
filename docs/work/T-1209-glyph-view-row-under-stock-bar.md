# T-1209 — In glyph mode the stock bar hides the map's northmost row when the view is at the map's north edge

**Source:** T-1193 (the stock bar across the top of the map view) · **Size:** S · **Needs:** none · **Status:** open

## Why

The stock bar (24 § Fortress screen layout) covers the map view's top row in both display modes, as the boxes over the graphical map cover theirs. In graphics mode the camera pans freely, so no tile stays under the bar. In glyph mode the camera's clamp keeps `camY ≥ 0`, so while the view is at the map's north edge the world's row `y = 0` is drawn under the bar and cannot be hovered or clicked; the keyboard cursor can still reach it (it keeps `CURSOR_SCROLL_MARGIN` from the view's edge, but the view cannot scroll further north), and then it is hidden under the bar. Row 0 is the map's edge, where little is built, but trees, shrubs and arriving creatures can stand there.

## What to do

Let the glyph camera's north clamp allow one row past the edge (`camY ≥ −1` while the stock bar shows), the row above the map drawn as the void, so the map's first row can sit just under the bar; or make the glyph cursor's margin count the bar as outside the view and move the view instead. Pick the one that keeps every other screen of the glyph view as it is (the world map, the screenshot crops), and pin it with a unit test: with the view at the north edge, the tile `(x, 0)` is under a cell of the map view below the bar, and the keyboard cursor on it is visible.

## Spec

23 § Viewport and camera (the glyph camera's clamp); 24 § Fortress screen layout (the stock bar).
