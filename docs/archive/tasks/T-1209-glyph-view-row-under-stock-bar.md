# T-1209 — In glyph mode the stock bar hides the map's northmost row when the view is at the map's north edge

**Closed:** 2026-12-14, in 867250df.

**Source:** T-1193 (the stock bar across the top of the map view) · **Size:** S · **Needs:** none · **Status:** open

## Why

The stock bar (24 § Fortress screen layout) covers the map view's top row in both display modes, as the boxes over the graphical map cover theirs. In graphics mode the camera pans freely, so no tile stays under the bar. In glyph mode the camera's clamp keeps `camY ≥ 0`, so while the view is at the map's north edge the world's row `y = 0` is drawn under the bar and cannot be hovered or clicked; the keyboard cursor can still reach it (it keeps `CURSOR_SCROLL_MARGIN` from the view's edge, but the view cannot scroll further north), and then it is hidden under the bar. Row 0 is the map's edge, where little is built, but trees, shrubs and arriving creatures can stand there.

## What to do

Let the glyph camera's north clamp allow one row past the edge (`camY ≥ −1` while the stock bar shows), the row above the map drawn as the void, so the map's first row can sit just under the bar; or make the glyph cursor's margin count the bar as outside the view and move the view instead. Pick the one that keeps every other screen of the glyph view as it is (the world map, the screenshot crops), and pin it with a unit test: with the view at the north edge, the tile `(x, 0)` is under a cell of the map view below the bar, and the keyboard cursor on it is visible.

## Spec

23 § Viewport and camera (the glyph camera's clamp); 24 § Fortress screen layout (the stock bar).

## Decision

The first way: the glyph camera's north clamp lets it stand one row north of the map (`camY = −1`) while the stock bar shows, that row drawn as the void under the bar, so the map's first row sits just under the bar. It is the smaller change, and the only one that alone works: the cursor's margin counting the bar would still need the view to scroll further north than the map, which the clamp forbids. It lives in the glyph view's clamp (`clampCam` in `src/render/map-view-glyph.ts`, the rows a bar covers given by the view's source, `coveredTop`), which the follow box and the app's resize clamp share; the pan, the cursor's scroll margin, Look's follow and the sidebar's turn go through it. Graphics mode is untouched (its camera pans freely and writes the glyph camera back clamped as before), and so are the screens that are not the fortress's map view: the world map, the screenshot crops and the save thumbnail keep their own clamps. A map shorter than the view (the small test maps, `played-halls`' 48 × 48 at 1920 × 1080) now starts under the bar, one row lower than before. Spec: 23 § Viewport and camera, 24 § Fortress screen layout.

## Progress

- Built: `clampCam` and `GlyphViewSource.coveredTop` (`src/render/map-view-glyph.ts`), set from `stockBarRect` by the app's and the fortress screen's glyph views; the resize clamp uses it. Test: `test/unit/ui/t1209-north-row.test.ts`.

- Gates: CI run 49448336061 green (e2e: 64 passed). No golden changed. Before/after pictures at 1920 × 1080: `out/t1209-bar-row-shots/` (`before-glyph-1920*.png`: the Designate cursor at row 0 hidden under the bar; `after-glyph-1920*.png`: row 0 under the bar, the cursor on it).
