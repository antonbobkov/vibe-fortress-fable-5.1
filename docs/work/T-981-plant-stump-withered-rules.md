# T-981 — When a stump and a withered crop are shown

**Source:** [T-954's work file](../archive/tasks/T-954-art-plants.md) · **Size:** S · **Needs:** T-941 · **Status:** open

Phase 3, presentation only.

## Why

T-954 draws a `stump` for every tree and a `withered` picture for every crop, as T-921's inventory counts them, but no rule of 23 shows either: felling a tree leaves a floor (03 § Tile transitions), and a crop that dies is removed (07). The pictures sit in the atlas unused.

## What to do

Decide, in 23 › Plants, whether the graphical map shows them, and from what it reads, with no simulation change. For example: a stump on a tile felled within the last game day, from the presentation's own memory of `TilesChanged` (lost on load), and the withered picture for a crop that lost a stage to a heatwave hour, until it grows again. Or say they are not shown and remove them from `art/plants.ts`.

## Files

`docs/02-systems/23-rendering.md` › Plants; `src/render/iso/layers/plants.ts`; `src/render/sprites/art/plants.ts` only if the pictures go.

## Gates

lint, typecheck, docs:check; the layer's unit test; every file under `test/golden/render/` byte-identical and the world hashes unchanged. No sweep.
