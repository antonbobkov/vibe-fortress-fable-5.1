# T-980 — Art: a dark species' creatures read against dark ground

**Source:** [T-950's work file](../archive/tasks/T-950-art-creatures-quadruped.md) · **Size:** S · **Needs:** T-950, the creatures layer · **Status:** open

## Why

Creature sprites take their species' colour by a plain multiply (23 § Graphical mode › The sprite atlas, Materials). A species whose colour is near black draws near black: the yak (`yak_black`, `#2E2A28`) and the bear (`bear_brown`, `#5A3A1E`) lose their eyes, hooves and the outline's contrast, and on cut rock or at night (one dim step) they read as a dark blot. The same holds for any later dark row.

## What to do

- Look at the yak, the bear, the mammoth and the mole hound on the cut, on grass and on a dimmed outdoor tile in the creatures layer's golden.
- If they do not read, decide one rule for 23 › Creatures and write it there: for example a rim of the species' colour lifted toward `text` on the outline's inner pixels when the colour's luminance is under a threshold (a new constant in `render/constants.ts`, *unmeasured*), drawn by the layer, not by each art batch.

## Files

The creatures layer (`render/iso/layers/creatures.ts`) or the tint (`render/sprites/tint.ts`), whichever the rule lands in.

## Gates

lint, typecheck, docs:check; a unit test of the rule; the creatures golden looked at. Presentation only, no sweep.
