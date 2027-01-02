# T-1959 — On a touchpad the map may run through its levels at one swipe

**Source:** work on T-1956, read from the code, not tried · **Kind:** input · **Severity:** medium on a laptop, none with a mouse · **Size:** S · **Needs:** somebody with a touchpad, best a Mac's · **Status:** open

The game goes one level up or down, and one step of the zoom, for each `wheel` event, however small its turn (`FortressScreen.wheel`). A mouse gives one event a notch. A touchpad gives dozens for one swipe of two fingers, each of a few pixels, and on a Mac they go on for a moment after the fingers are lifted. A swipe would so go through many levels. A pinch in Chrome and Firefox comes as `Ctrl` + wheel in the same small pieces, and would go from the nearest zoom to the farthest at once; a pinch in Safari comes another way and is counted in steps (T-1956).

## What to do

Try it on a touchpad first. If it is so, add up the small turns in `platform/input.ts` and hand on one step when they come to about a notch, so that nothing changes for a mouse, whose single events are of a notch or more.

## Done when

A swipe on a touchpad goes a level or a few, a pinch in Chrome a zoom step or two, a mouse's notch one of each as before, with a unit test of each.
