# T-980 — Art: a dark species' creatures read against dark ground

**Closed:** 2026-12-08, in a2183beb.

**Source:** [T-950's work file](T-950-art-creatures-quadruped.md) · **Size:** S · **Needs:** T-950, the creatures layer · **Status:** open

## Why

Creature sprites take their species' colour by a plain multiply (23 § Graphical mode › The sprite atlas, Materials). A species whose colour is near black draws near black: the yak (`yak_black`, `#2E2A28`) and the bear (`bear_brown`, `#5A3A1E`) lose their eyes, hooves and the outline's contrast, and on cut rock or at night (one dim step) they read as a dark blot. The same holds for any later dark row.

## What to do

- Look at the yak, the bear, the mammoth and the mole hound on the cut, on grass and on a dimmed outdoor tile in the creatures layer's golden.
- If they do not read, decide one rule for 23 › Creatures and write it there: for example a rim of the species' colour lifted toward `text` on the outline's inner pixels when the colour's luminance is under a threshold (a new constant in `render/constants.ts`, *unmeasured*), drawn by the layer, not by each art batch.

## Files

The creatures layer (`render/iso/layers/creatures.ts`) or the tint (`render/sprites/tint.ts`), whichever the rule lands in.

## Gates

lint, typecheck, docs:check; a unit test of the rule; the creatures golden looked at. Presentation only, no sweep.

## Decisions

- **Looked:** on the cut (`#2a303c`) the yak is a black blot and loses its outline; the bear, mammoth and mole hound read on grass but dim to brown blots one step into the night. So the rule: a species-coloured creature whose colour's relative luminance (sRGB) is under `CREATURE_RIM_LUMINANCE` = 0.07 (*unmeasured*) has a rim: its opaque pixels just inside the outline ring (`tint.ts`'s `rimMask`) are tinted by its colour moved `CREATURE_RIM_LIFT` = 0.45 (*unmeasured*) toward `text`, dimmed with its tile. 0.07 takes the yak (0.025), bear (0.053), mammoth (0.058) and mole hound (0.060) and leaves the boar (0.082) and the hostile red (0.17).
- Drawn by the layer and the tint, not the art: `SpriteOp.rim`, set by the creatures layer's `blit`; the raster backend keeps each frame's rim mask, the canvas backend's tint cache keys on (frame, colour, rim). No new atlas frames.
- 23 › Creatures and the tuning constants table say it; the constants are in `render/constants.ts`'s sprite block.
- Tests: `t980-t997-creature-colour.test.ts` (which species get a rim; the mask of a square; a yak drawn by the layer carries its rim and only its rim pixels change).
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
