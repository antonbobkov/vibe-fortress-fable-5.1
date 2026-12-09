# T-1007 — The fluids and weather layers' numbers into render/constants.ts

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-938's work file](T-938-iso-fluids-fire-weather.md) · **Size:** S · **Needs:** T-938 · **Status:** open

## Why

T-938 kept its numbers in its layer files, as T-942 kept `ISO_STEP_TWEEN_MS` (T-999): `WATER_ALPHA`, `VEIL_SLOW`, `VEIL_ALPHA` in `src/render/iso/layers/fluids.ts`; `RAIN_CYCLE`, `RAIN_FALLING`, `RAIN_FALL_PX`, `SNOW_CYCLE`, `SNOW_FALL_PX`, `STORM_SLOT`, `STORM_ONE_IN`, `STRIKE_ONE_IN`, `FLASH_FRAME`, `FLASH_ALPHA` in `src/render/iso/layers/weather.ts`. The workflow puts every render constant in `src/render/constants.ts` and 23's Tuning constants table.

## What to do

- Move them, with their values and meanings, to `src/render/constants.ts` (prefixed `ISO_` where the table's graphical rows are), and add their rows to 23 › Tuning constants, each set by judgement marked *unmeasured*.
- The layers and `test/unit/render/iso/t938-fluids.test.ts` import them from there.

## Files

`src/render/constants.ts`, `src/render/iso/layers/fluids.ts`, `src/render/iso/layers/weather.ts`, the test, `docs/02-systems/23-rendering.md`.

## Tests

The existing ones; every golden byte-identical.

## Decisions (as done)

- Moved to `src/render/constants.ts` under `// Graphical mode: fluids and weather`, prefixed `ISO_`: `ISO_WATER_ALPHA`, `ISO_VEIL_SLOW`, `ISO_VEIL_ALPHA`, `ISO_RAIN_CYCLE`, `ISO_RAIN_FALLING`, `ISO_RAIN_FALL_PX`, `ISO_SNOW_CYCLE`, `ISO_SNOW_FALL_PX`, `ISO_STORM_SLOT`, `ISO_STORM_ONE_IN`, `ISO_STRIKE_ONE_IN`, `ISO_FLASH_FRAME`, `ISO_FLASH_ALPHA`, values unchanged; their rows are in 23 › Tuning constants, each *unmeasured* but `ISO_FLASH_FRAME` (a choice of frame, not a measure). `CROWN_PX` (a drawing offset of the fire sprite) stays in `fluids.ts`.
- `layers/fluids.ts`, `layers/weather.ts`, `t938-fluids.test.ts` and the `iso/fluids-brook` golden's test import them from there.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
