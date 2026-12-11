# T-986 — The weather layer draws T-955's rain, snow, storm and veils

**Closed:** 2026-12-08, in 034e5832.

**Source:** [T-955](T-955-art-effects.md) · **Size:** S · **Needs:** T-938, T-955 · **Status:** open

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

## Decisions (made in the work)

- **Done with T-938**, in its `layers/weather.ts`: the layer draws, for 06's state, the sprites `WEATHER_FX` names, on the outdoor ground in view (T-938's work file, Decisions: where the weather lands, rain and snow, storm, veils). `art/fluids.ts` draws no drops or flakes.
- **Rain** draws `fx:weather/rain`'s `fall` frame along a drop's fall and its `splash` frames where it lands; **snow** `fx:weather/snow`'s four `fall` frames as the flake drifts down; the **storm** `fx:weather/storm`'s `strike` frames through a striking slot, with every outdoor ground tile flashing white on the stroke's frame; **fog, heatwave and cold snap** one veil per outdoor ground tile in its first animation (`drift`, `shimmer`, `rime`).
- **Veils thin and out of step.** Drawn at full opacity and all on one frame, T-955's fog veils over a field overlapped into diagonal stripes. Each is drawn at 0.7 opacity, drifting a frame every four sprite frames, from a frame its tile's hash picks. With Reduced motion each keeps that frame: still, but not every veil on its first frame (the reading of "veils on their first frame" is "veils do not move").
- **Tests** are in `test/unit/render/iso/t938-fluids.test.ts` (`describe('T-986 …')`): each state draws its `WEATHER_FX` sprites over outdoor ground only; one ground tile in about `PARTICLE_ONE_IN` carries rain; the storm flashes only on a striking slot's stroke frame; Reduced motion drops the particles, strikes and flash.
