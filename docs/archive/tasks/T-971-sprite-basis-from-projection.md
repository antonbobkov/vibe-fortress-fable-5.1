# T-971 — The sprite raster's steep basis from the projection's constants

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-931](T-931-sprite-atlas-core.md) · **Size:** S · **Needs:** T-931, the iso projection task · **Status:** open

## Why

The sprite atlas and the iso projection were built side by side. The projection's constants (`ISO_TILE_W`, `ISO_TILE_H`, `ISO_LEVEL_PX`, `ISO_OBJECT_PX`) did not exist yet, so `src/render/sprites/raster.ts` writes the steep diagonal's numbers (32, 24, 10, 15) once as module constants (`STEEP_TILE_BASIS`, `STEEP_OBJECT_BASIS`). It also has its own `SpriteBasis` type, which has the same six fields as the projection's basis but is not the same type.

## What to do

- In `raster.ts`, build `STEEP_TILE_BASIS` and `STEEP_OBJECT_BASIS` from the `ISO_*` constants of `src/render/constants.ts`, and delete the local numbers.
- Make `SpriteBasis` the projection's basis type, either as an alias or with the projection's type used directly, so a sprite's `draw` context and `IsoProjection` share one type.
- Make sure the atlas still draws byte-identical pages: T-931's determinism test plus a hash of one built page taken before the change.

## Files

`src/render/sprites/raster.ts`, plus imports in `registry.ts` and `atlas.ts` if the type moves.

## Gates

lint, typecheck, docs:check, `test/unit/render/sprites/`; every golden byte-identical. No sweep.
