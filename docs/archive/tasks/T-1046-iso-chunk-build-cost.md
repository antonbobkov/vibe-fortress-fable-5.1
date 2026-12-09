# T-1046 — One chunk's static layers within the 2 ms budget

**Closed:** 2026-12-08, in 569ef373.

**Source:** [T-1025's work file](T-1025-iso-layer-level-versions.md) (its measurement) · **Size:** M · **Needs:** T-1025 · **Status:** open

## Why

performance-budget.md § Rendering budget gives redrawing one chunk's static layer 2 ms. On the reference fortress a surface chunk (16 × 16 tiles, items on most of them, workshops and furniture) takes about 4 ms to build: with T-1025 one item hauled a tile each frame builds only that chunk on its level, and that alone puts the moved frame about 3.5–4 ms over the still one. A profile of full rebuilds puts about a fifth in the scene's step 5 (`SceneLayers.itemsIn` through `entities.at`, which copies, filters by position and sorts the tile's bucket per call), then `SpriteAtlas.frame` per op, the cut's mask, and the building and terrain lookups per tile.

## What to do

- Ask 13 for a tile's loose items without the copy and sort (a reader over its `looseItems` index, presentation only and unsaved, as `renderChangesSince` is), or let `itemsIn` read the spatial bucket without allocating.
- Keep each frame lookup (`atlas.frame` by sprite, animation, frame and facing) in a table per atlas.
- If that is not enough, build a dirty item tile's layer in smaller parts (a quarter chunk) when only items changed.
- Measure the moved-item frame on the reference fortress before and after; every golden unchanged; world hashes unchanged.

## Files

`src/render/scene/scene.ts`, `src/render/iso/renderer.ts`, `src/render/sprites/atlas.ts` (owner's agreement), 13's reader if one is added (13 § Interfaces › Reader); 23 › Performance.

## Gates

lint, typecheck, interface:check, docs:check; the iso unit tests; every iso and render golden byte-identical; world hashes unchanged.

## Decisions (made in the work, with T-968)

- **Done here:** the buildings layer reads a face's charge from the scene's index (`SceneLayers.charge`), not through a tile's items lookup; the renderer's context keeps `atlas.frame`'s answers per sprite and animation; a rebuilt chunk whose flat ops come out alike keeps its flat layer and version; the canvas backend patches a kept layer canvas within the box of the changed ops instead of drawing it again whole.
- **Not done:** 13's loose-item reader and quarter-chunk layers. Building the hauled item's surface chunk now costs 1.3–2.2 ms in Chromium and 1.2–1.7 ms in Node on GitHub's runners (the moved frame minus the still one, two runs), at the 2 ms budget; the moved frame is 6.8–8.2 ms in Chromium. What margin is left is in `T-1051.md`.
