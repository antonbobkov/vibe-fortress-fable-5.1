# T-981 — When a stump and a withered crop are shown

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-954's work file](T-954-art-plants.md) · **Size:** S · **Needs:** T-941 · **Status:** open

Phase 3, presentation only.

## Why

T-954 draws a `stump` for every tree and a `withered` picture for every crop, as T-921's inventory counts them, but no rule of 23 shows either: felling a tree leaves a floor (03 § Tile transitions), and a crop that dies is removed (07). The pictures sit in the atlas unused.

## What to do

Decide, in 23 › Plants, whether the graphical map shows them, and from what it reads, with no simulation change. For example: a stump on a tile felled within the last game day, from the presentation's own memory of `TilesChanged` (lost on load), and the withered picture for a crop that lost a stage to a heatwave hour, until it grows again. Or say they are not shown and remove them from `art/plants.ts`.

## Files

`docs/02-systems/23-rendering.md` › Plants; `src/render/iso/layers/plants.ts`; `src/render/sprites/art/plants.ts` only if the pictures go.

## Gates

lint, typecheck, docs:check; the layer's unit test; every file under `test/golden/render/` byte-identical and the world hashes unchanged. No sweep.

## Decisions (as done)

- **Both are shown, from presentation memory, with no simulation change.** 23 › Plants now has the rules.
- **Withered.** The plants layer remembers, per renderer, each crop's stage as it last drew it (tile → species, stage, withered). A crop seen at a lower stage than last time (07's heatwave wilting, which has no event) is drawn `withered` until it is seen at a higher stage; a different species on the tile, or no crop, starts afresh. A withered crop does not sparkle. A crop that wilted out of view is drawn at its stage: the memory is of what was drawn.
- **Stump.** 03's `TreeFelled` (`tile`, `species`), heard through the new event hook (`render/iso/layer-events.ts`, T-1013), leaves `plant:<species>`'s `stump` on the tile for `STUMP_TICKS` (a game day) from the first frame after the event, drawn in the moving pass at the plant's place, while the tile is a `floor` with no building and no crop; the memory is the renderer's (lost on load; a new map clears it). In the moving pass because it ends with no event: a static picture would need a timed dirty mark. Only a woodcutter's felling makes one (a burnt tree emits no `TreeFelled`).
- **Seen.** `stump-*.png`, `withered-*.png` in the scratchpad's `gfx/t981/`.
- **Tests.** `t941-plants.test.ts` › T-981: a crop that loses a stage is withered until it grows; a felled tree's stump for a day, not under a building, gone with the day or when the floor changes.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
