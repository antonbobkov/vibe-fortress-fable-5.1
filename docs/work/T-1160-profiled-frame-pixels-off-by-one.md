# T-1160 — The profiled graphics measurement finds pixels off by one at zoom 1

**Source:** T-1115's third pass ([report](../../reports/audits/2026-12-13-graphics-frame-at-zoom-1-pass-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

`measure.yml -f suite=graphics -f perf_env=GRAPHICS_PROFILE=1` on branch t1115-zoom1 failed its pixel check on the reference fortress three times: 916, 461 and 916 pixels differ in 41–47 compared frames, each by at most 1 (runs 49048834411, 49053727491, 49057976639). The unprofiled runs of the same commits find 0. The first of the three came before the pass changed the composer: its only change to the frame was a case held still for 90 frames before it was timed. T-1090's profiled runs on its own branch found 0.

A difference of 1 is canvas blending rounded per draw. It is the known way a creature's layers drawn as one (a run) differ from the same layers drawn one by one, where a pixel neither clear nor opaque lies over another's. So something that depends on time decides differently in the composed backend and in the reference one: the runs made each frame (at most 24), the layers built ahead within `ISO_AHEAD_BUILD_MS`, or the held view's budget. The profiler slows the frames down, and the paths taken change.

## What to do

- Find which frames and cases differ: report per case in `graphics-frame-page.ts`, and save the two frames of the first that differs as PNGs in the run's artifacts.
- If it is runs, make the reference backend take the same runs, or make the run draw match layer-by-layer drawing.

## Tests

The profiled graphics measurement finds 0 pixels differ on two runs.

## Progress

- 2026-12-13, from T-1181/T-1182 (branch `t-gfx-items`): the page now saves the first compared frames that differ (`out/graphics-differ-<fixture>-<n>.png`, composed then reference, 4×) and lists the ops over the first one's box. With T-1181's one mark per workshop, T-1182's shadow and stockpile shade, the unprofiled zoom-1 case of the reference fortress fails every time: 299 pixels by 1, in every compared frame, all at one spot of the river (x 686–702, y 724–737 of the view, a diagonal strip along a tile edge). Over it: the z 25 water layer's half-clear ops (alpha 0.55–0.87, tinted) and the moving animated water (`10448`, alpha 1), buried under z 27. Runs 49146980865, 49150905230, 49151605219. What was tried on GitHub (each run once): the looks all off: 0; the shadow off: 181; the items' looks off: 379; T-1184 off or the cross-chunk redraw off: 299; the reference backend's kept canvases uncapped: 756, elsewhere; every backend uncapped: 299; every canvas `willReadFrequently` (all on the CPU): 299. So it is not the kept canvases' cap, nor GPU against CPU blending: the composer draws that spot otherwise than op by op, deterministically, once the moving lists change. A translucent water op drawn twice or left out of a cell over water of nearly its own colour would differ by 1; look at the buried pictures' boxes and the cells drawn again there.
- 2026-12-14 (resumed on `t1160-pixels`): two separate faults. (1) Runs: on the played fixture (probe run 49163477197, branch `t1160-probe1`) 9 pixels differ where a dwarf's run takes in a standing picture drawn again over it (frame 18658) whose half-clear pixels lie over the dwarf's; a fresh composer gives the same pixels as the long-running one, so it is the run drawn as one. The WIP `run-joins.ts` ends the run there: checked in Node with that run's real frames on a canvas that rounds per draw (straight and premultiplied): 4 pixels differ without it, 0 with; `t1160-run-joins.test.ts` passes with it and fails without. Kept. (2) The reference fortress's river (148–299 px): a fresh composer drawing the same list gives the reference's pixels; the long-running one keeps differing after its frame, bases, layer canvases, runs, tinted frames and silhouettes are made anew (and with every canvas on the CPU, run 49152742546), so it is state the resets did not touch: the held and ahead queues (they store layers into the kept canvases before the composer draws). Not reproduced in Node (the zoom-1 case played 60 frames, with the 640 ticks before it, the clock scaled to the browser's: 0 pixels differ). Next: probe run on `t1160-probe2` (49224898944) reports, at the first differing pixel, each layer's kept canvas against a fresh render, the queues' layers that share a listed key, and the bases.
