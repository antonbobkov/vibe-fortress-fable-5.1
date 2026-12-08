# T-986 — The weather layer draws T-955's rain, snow, storm and veils

**Source:** [T-955](../archive/tasks/T-955-art-effects.md) · **Size:** S · **Needs:** T-938, T-955 · **Status:** open

## Why

T-938's work file has its art file (`art/fluids.ts`) draw "drops, flakes" for rain and snow, and T-955's has its art file draw rain, snow, the storm and the fog, heat and frost veils. T-955 drew them, under keys of its own (`fx:weather/rain`, `fx:weather/snow`, `fx:weather/storm`, `fx:veil/fog`, `fx:veil/heat`, `fx:veil/frost`; `WEATHER_FX` in `art/effects.ts` maps each `weatherStates` row to its sprites). Two drawings of the same particle would split the look, and a key defined twice fails the atlas build.

## What to do

- `layers/weather.ts` takes its particles and veils from `WEATHER_FX`: rain's `fall` frame per drop and `splash` where it lands, snow's four `fall` frames as it drifts, the storm's `strike` now and then over the outdoor columns with the outdoors' white flash, and one veil per outdoor tile (fog, heatwave, cold snap). Reduced motion: no particles, veils on their first frame.
- `art/fluids.ts` draws no drops or flakes of its own; mist and smoke veils and flames stay its own.

## Files

`src/render/iso/layers/weather.ts`, `src/render/sprites/art/fluids.ts` (T-938's).

## Spec

None changes: 23 › Fluids, fire and weather already says it.

## Tests

Unit: each weather state draws its `WEATHER_FX` sprites over outdoor tiles only; Reduced motion drops the particles.

## Gates

lint, typecheck, docs:check, the unit test; every golden under `test/golden/render/` byte-identical. Presentation only, no sweep.
