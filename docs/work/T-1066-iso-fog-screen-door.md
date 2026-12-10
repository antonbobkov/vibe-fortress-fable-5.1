# T-1066 — Fog is a regular screen-door pattern over the whole surface

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The fog veil (`fx:veil/fog`, `art/effects.ts`) is drawn per outdoor tile with ordered (Bayer) dithering for its transparency. Tile by tile the dots line up, so a foggy surface is a fixed grid of light dots over everything, with the dark of the fog's lighting step under it. It reads like a screen door or a broken monitor rather than mist, and it hides the colours of everything under it at zoom 2 and 3. `played-halls` opens in fog at midnight, so every clip of it shows this.

- Clip: `npm run record -- --fixture played-halls --ticks 120 --every 2 --zoom 2 --size 640x400 --center 23,13,32 --stills 6 --out out/t-gfx-playtest-shots/halls-gloam-fight.png`
- Stills: `out/t-gfx-playtest-shots/halls-night-zoom4-frames/000.png` (zoom 4: the dot grid), `out/t-gfx-playtest-shots/halls-day-zoom4-frames/000.png` (the same ground clear, for comparison), `out/t-gfx-playtest-shots/halls-gloam-fight-frames/000.png`.

## What to do

- Draw fog as soft banks: a few large low-alpha blobs drifting across several tiles (a noise field sampled in world space, so tiles join), with real alpha (the canvas has it; the raster backend can blend) instead of a stippled pattern; denser toward the view's edge or far from the fortress.
- Keep the one lighting step fog gives (23 § Lighting).
- With Reduced motion the banks stand still.

## Tests

Unit: a foggy frame's ground pixels, compared with the same frame clear, change smoothly (no repeating 4×4 pattern: the difference image's 4×4 autocorrelation stays below a bound). Graphics goldens with fog re-recorded and named.
