# T-1025 — Render-dirty versions per chunk and level

**Source:** [T-1005's work file](../archive/tasks/T-1005-iso-items-cached.md) · **Size:** M · **Needs:** T-1005 · **Status:** open

## Why

The graphical map's static layers are versioned per chunk column, every level together (T-935), so one item hauled on the surface builds that column's layer again on every level the cut draws. On the reference fortress at 1920 × 1080 and zoom 3, one item moved a tile each frame adds about 3–4 ms to the frame's build (13.1–13.8 ms against 10.7–11.8 ms still, T-1005's timings), against the budget's 2 ms for one chunk's layer.

## What to do

- Keep a version per chunk column and level in `render/iso/layer-cache.ts` beside the column's, and let a mark name its level: an item's change touches only its level's layer (what it shows below it does not change), a tile's change its level and the levels whose cut it changes (the column, as now).
- 13's `items.renderChangesSince` names chunk columns; give it the level too (a chunk index of `Map3D.chunkOf`), or have the items layer mark only the levels it drew items on.
- Measure the moved-item frame on the reference fortress before and after.

## Files

`src/render/iso/layer-cache.ts`, `src/render/iso/renderer.ts` (the version a layer is checked against), `src/render/iso/layers/items.ts`, `src/systems/items/api.ts` and 13 § Interfaces › Reader if the reader changes; 23 › Performance.

## Gates

lint, typecheck, interface:check, docs:check; the T-935 and T-1005 unit tests; every iso golden unchanged; world hashes unchanged.
