# T-1207 — A chop box drawn while paused over built trees shows no marks in graphics mode

**Closed:** 2026-12-14, in abac82e0.

**Source:** [T-1204](T-1204-panel-hides-centred-wagon.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Found by `test/unit/gfx-playtest-5-paused-marks.test.ts` once T-1204 moved its view. On `test/fixtures/played-halls.deepholm` in graphics mode at 1280 × 800, with the Designate panel open on Chop trees, the view centred on (40, 25, 32) and drawn, a box from (40, 25) to (50, 35) made with the keys while paused designates 19 trees, but the next frames draw none of their chop marks: a fresh map painter draws them (9036 bytes of the map differ). The same box over the meadow at (38, 23) shows at once, which is the case play-test 5 fixed (`Game.markPaused`). It happens on master before T-1204 too (centre and cursor set by hand); the test now keeps its old box and names this file.

## What to do

Find why the paused marks (`IsoRenderer.markPaused`: the command's tiles and its queued events) do not rebuild the layers that hold those trees' overlays (a tree's tile, its trunk's level, or the column's surface the overlay is drawn on may lie in a chunk or a level the marks miss), and mark them. Then let the test use the view as it stands (`mapView.centre()` and the cursor where it starts).

## Tests

Unit: the play-test 5 test with its box at (40, 25) on the played fixture: the frame after the box equals a fresh painter's, in the map rect.

## Progress

- 2026-12-14 (done): no layer was stale. The paused marks rebuild the trees' chunk, the backend's layer canvases and the composer's base come out right, but the composer draws a frame again only in the cells that changed, under one clip of all their rectangles, and the raster canvas the game draws on in Node (`app/raster-canvas.ts`) kept the last rectangle of a path alone; when the changed cells made more than a few rectangles, most of them were left as the last frame drew them. A browser canvas clips to all of them, so the live game was not affected. The raster canvas now keeps a path of rectangles and clips to their union within the clip it narrows. The play-test 5 test keeps its view-as-it-stands case and adds the box at (40, 25) (9549 bytes stale before), with a raster-canvas clip test; tooling.md § Screenshots says what the raster canvas clips.
