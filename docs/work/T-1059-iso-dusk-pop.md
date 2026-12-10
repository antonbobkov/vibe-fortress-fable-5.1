# T-1059 — Dusk and dawn switch the whole map's light in one frame

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The renderer lights the outdoors in whole steps: `night = daylight ? 0 : storm ? 2 : 1` (`src/render/iso/renderer.ts`), each step a `DIM_FACTOR` of 0.55. When 06 turns `isDaylight` off at dusk, every outdoor tile in view drops to 55% between one frame and the next, and the static layers are all rebuilt at the new light key in the same frame. In a clip it reads as a flicker, not an evening: the raid clip below goes from afternoon to night between two frames a tenth of a second apart, mid-fight.

- Clip: `npm run record -- --fixture played-fortress --scene raid --ticks 200 --every 2 --zoom 2 --size 640x400 --center 50,89,27 --stills 10 --out out/t-gfx-playtest-shots/pf-raid.png`
- Stills: `out/t-gfx-playtest-shots/pf-raid-frames/060.png` (day) and `070.png` (night).

## What to do

- Light the outdoors by a fraction, not a step: over the last game hour before dusk and the first after dawn (or over a presentation-clock fade of about a second when the step changes), dim by `DIM_FACTOR ** t` with `t` going 0 → 1. Keep the cached static layers keyed by whole steps, and draw the in-between with a dark overlay of the outdoor ground (or a second key at half a step) so the layer cache is not rebuilt every frame.
- Reduced motion keeps today's single step.
- Glyph mode is untouched.

## Tests

Unit: three frames across dusk on a test world show the outdoor ground's colour falling in at least two steps between day and night. Graphics goldens at dusk only, re-recorded and named.
