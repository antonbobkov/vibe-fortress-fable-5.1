# T-1025 — Render-dirty versions per chunk and level

**Closed:** 2026-12-08, in 147c957e.

**Source:** [T-1005's work file](T-1005-iso-items-cached.md) · **Size:** M · **Needs:** T-1005 · **Status:** open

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

## Decisions (made in the work)

- **A chunk of one level has a version of its own.** `LayerCache` keeps, beside each chunk column's version, one per chunk column and level (`levelVersions`, `(z × rows + cy) × cols + cx`); a layer's version is the sum of its column's and its level's, so a column mark (a tile changed: it can change what the cut shows below it) still builds the column's layers on every level, and a level mark builds that level's alone. `DirtyMarks` gains `level(cx, cy, z)`; the cache takes the map's depth (`new LayerCache(w, h, d)`).
- **13 names the level.** `items.renderChangesSince(generation)` returns chunks as `Map3D.chunkOf` numbers them (`(z × chunksPerCol + cy) × chunksPerRow + cx`), not chunk columns: `ItemCore` stamps `chunkOf(tile)`. Still never saved, read by no rule and drawing no random (world hashes unchanged: `world-hashes`, `world-hash-script`, `t176-seed-hashes` locally). 13 § Interfaces › Reader says so. The items layer's poll marks each chunk on its own level: an item is drawn only on the level it lies on, and its static-or-moving choice reads only its own level.
- **Measured.** On the reference fortress one item moved a tile each frame built every level drawn of its chunk column (9 levels, 612 layer builds in 60 frames); now one (140 builds: the 81 of the first frame and one a frame). The frame falls less than the build count: the levels below the surface show little and cost little to build; the surface chunk itself costs about 4 ms (a 16 × 16 chunk of items, buildings and terrain; the 2 ms budget for one chunk is not met). That cost is the follow-up `T-1046.md`. The combined timings of this batch are in T-1026's file.
- **Expectations changed.** `t1005-items-cached` "13 counts a generation per change and names the chunk columns changed since one": the chunks named are now `Map3D.chunkOf` numbers, which is exactly what this task changes.
