# T-1008 — The storm's stroke falls where 06's lightning strikes

**Source:** [T-938's work file](../archive/tasks/T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938 · **Status:** open

## Why

The weather layer draws a storm's strokes on ground tiles picked by a hash of the clock, "now and then", while 06 emits a `LightningStrike` naming a real tile, which 05 may set alight. The picture's strokes never meet the fires the sim's lightning starts, and a real strike shows no stroke.

## What to do

- Keep the "now and then" strokes and flash, and also draw `fx:weather/storm`'s `strike` frames on a `LightningStrike`'s tile for the four sprite frames after the event reaches the renderer (the scene's presentation memory, as a firebloom's bloom), with the white flash of the outdoors on its stroke frame. Not with Reduced motion.

## Files

`src/render/iso/layers/weather.ts`; `src/render/scene/scene.ts` if the strike is remembered there.

## Tests

Unit: a `LightningStrike` draws the stroke on its tile for four frames and flashes; none with Reduced motion.
