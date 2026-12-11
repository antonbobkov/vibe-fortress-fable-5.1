# T-1060 — A storm by day looks like a sunny day with a few drops

**Closed:** 2026-12-10, in 1dfc5e20.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

- **No gloom.** The renderer dims the outdoors only at night (two steps for a night storm), so `overcast`, `rain` and `storm` by day are drawn at full sun. A storm with lightning setting trees alight plays on bright yellow-green grass.
- **Too few drops.** Rain and snow fall on one ground tile in `PARTICLE_ONE_IN` (16, shared with glyph mode's `'` and `*`). In a 480×320 view at zoom 3 a storm shows one or two drops. The play-test doubled what each drop draws (two streaks, brighter: `art/effects.ts`), but a storm still reads as a drizzle, and snowflakes (a 3 px plus) are lost on snowed ground.

- Clip: `npm run record -- --fixture played-fortress --scene storm --ticks 160 --every 2 --zoom 2 --size 640x400 --center 55,80,27 --stills 6 --out out/t-gfx-playtest-shots/pf-storm.png`
- Stills: `out/t-gfx-playtest-shots/pf-storm-frames/006.png` (a storm at full sun), `out/t-gfx-playtest-shots/pf-rain-zoom3-after-frames/003.png` (zoom 3, after the drop fix: two drops in view), `out/t-gfx-playtest-shots/ref-snow-zoom3-frames/003.png` (one flake).

## What to do

- Give the graphics renderer its own particle density (a constant beside `ISO_RAIN_CYCLE`), by weather: rain about one tile in six, a storm one in three, snow one in five; leave `PARTICLE_ONE_IN` to glyph mode.
- By day, `overcast` and `rain` dim the outdoors half a step and `storm` a full step (through the same light key as night, or a cool grey overlay of the outdoor ground), so the strike's white flash reads against a dark sky.
- Snowflakes: a 5 px flake (a cross with a lit centre) with its shade, so it reads on snow.

## Decisions

- By day `ISO_GLOOM_STEPS` darkens the outdoors: overcast and rain half a step, a storm a whole step, through the same parts of a step as dusk (T-1059), so a gloomy dusk falls from the gloom to the night. Night is unchanged (one step, two in a storm).
- The graphical map's own densities: `ISO_RAIN_ONE_IN` 6, `ISO_STORM_RAIN_ONE_IN` 3, `ISO_SNOW_ONE_IN` 5; `PARTICLE_ONE_IN` stays glyph mode's.
- The flake is five pixels across (a plus, then a cross, as it turns) with a white centre and a blue-grey shade one pixel below and right of each of its pixels.
- The played fixture loads on an overcast afternoon, so every golden drawn on it by day darkens half a step: `creatures-raid`, `effects-volley`, `iso-raid`, `iso-surface`, `items-stockpile`, `marks-tools`, `plants-woods`; `fluids-brook` draws rain and a storm.

## Tests

Unit: a storm by day draws the outdoor ground darker than `clear`; a view of rain at zoom 2 holds at least N drops. Graphics goldens with weather re-recorded and named.
