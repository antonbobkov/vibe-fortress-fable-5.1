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
