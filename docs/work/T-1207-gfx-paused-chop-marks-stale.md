# T-1207 — A chop box drawn while paused over built trees shows no marks in graphics mode

**Source:** [T-1204](../archive/tasks/T-1204-panel-hides-centred-wagon.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

Found by `test/unit/gfx-playtest-5-paused-marks.test.ts` once T-1204 moved its view. On `test/fixtures/played-halls.deepholm` in graphics mode at 1280 × 800, with the Designate panel open on Chop trees, the view centred on (40, 25, 32) and drawn, a box from (40, 25) to (50, 35) made with the keys while paused designates 19 trees, but the next frames draw none of their chop marks: a fresh map painter draws them (9036 bytes of the map differ). The same box over the meadow at (38, 23) shows at once, which is the case play-test 5 fixed (`Game.markPaused`). It happens on master before T-1204 too (centre and cursor set by hand); the test now keeps its old box and names this file.

## What to do

Find why the paused marks (`IsoRenderer.markPaused`: the command's tiles and its queued events) do not rebuild the layers that hold those trees' overlays (a tree's tile, its trunk's level, or the column's surface the overlay is drawn on may lie in a chunk or a level the marks miss), and mark them. Then let the test use the view as it stands (`mapView.centre()` and the cursor where it starts).

## Tests

Unit: the play-test 5 test with its box at (40, 25) on the played fixture: the frame after the box equals a fresh painter's, in the map rect.
