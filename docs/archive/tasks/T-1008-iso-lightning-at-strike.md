# T-1008 — The storm's stroke falls where 06's lightning strikes

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-938's work file](T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938 · **Status:** open

## Why

The weather layer draws a storm's strokes on ground tiles picked by a hash of the clock, "now and then", while 06 emits a `LightningStrike` naming a real tile, which 05 may set alight. The picture's strokes never meet the fires the sim's lightning starts, and a real strike shows no stroke.

## What to do

- Keep the "now and then" strokes and flash, and also draw `fx:weather/storm`'s `strike` frames on a `LightningStrike`'s tile for the four sprite frames after the event reaches the renderer (the scene's presentation memory, as a firebloom's bloom), with the white flash of the outdoors on its stroke frame. Not with Reduced motion.

## Files

`src/render/iso/layers/weather.ts`; `src/render/scene/scene.ts` if the strike is remembered there.

## Tests

Unit: a `LightningStrike` draws the stroke on its tile for four frames and flashes; none with Reduced motion.

## Decisions (as done)

- The weather layer hears 06's `LightningStrike` through the event hook (`layer-events.ts`, T-1013) and keeps, per renderer, the strike's tile and the clock of the first frame after it (stamped by that frame's first moving-pass call). For the four frames of `fx:weather/storm`'s `strike` from then (`ISO_STORM_SLOT`), the stroke is drawn on that tile (at a liquid's surface when it is one), unlit, and on its stroke frame (`ISO_FLASH_FRAME`) every outdoor ground tile in view flashes white, once even when the storm's own strike flashes the same frame. It draws whatever the weather is by then, where the tile is ground the moving pass visits. With Reduced motion a strike heard is dropped. The "now and then" strokes are unchanged.
- **Tests.** `t938-fluids.test.ts` › T-1008: a strike's stroke on its tile for four frames, the flash on its stroke frame only, then gone; drawn with the weather cleared; nothing with Reduced motion.
- **Seen.** `lightning-before.png`, `lightning-after.png` in the scratchpad's `gfx/t981/`.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
