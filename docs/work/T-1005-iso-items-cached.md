# T-1005 — Items cached in the graphical map's static layers

**Source:** [T-940's work file](../archive/tasks/T-940-iso-items.md) · **Size:** M · **Needs:** T-940 · **Status:** open

## Why

The items layer draws every item in the moving pass, every frame, because 13 lifts, drops, stores and takes out items with no event that names the tile (its listeners are its own), so a cached static layer would keep drawing a hauled item. On the reference fortress at 1920 × 1080 and zoom 3 (items on about 7,200 of its 9,216 surface tiles) building a frame's draw list takes about 17 to 21 ms against 5.5 to 6 ms without the layer; the profile puts most of it in the scene's step 5 (`SceneLayers.itemsIn`: the spatial lookup, a copy of each item and its value, per tile per frame), the rest in the 3,700 more moving ops sorted and the occluders redrawn over them. On the played fixture at its wagon the layer adds about 0.3 to 0.5 ms. The budget is 3 ms (performance-budget.md § Rendering budget, *unmeasured*).

## What to do

- Give the presentation a render-dirty signal for items: a per-tick batch event from 13 naming the tiles whose loose items changed (placed, lifted, contained, taken out, created, destroyed, merged, split, rotted), listed in 13 § Interfaces and 23 § Events consumed; or a reader method the renderer polls once a frame for the tiles changed since a generation number.
- Move the items layer back to the static pass, marking those tiles dirty through `registerDirtyRule`; keep the rotten heap's flies (two frames) in the moving pass.
- Measure the frame build on the reference fortress before and after, and replace the budget's *unmeasured* mark for the frame build if it is met.

## Files

Owns: the event or reader method in `src/systems/items/` and its spec lines, `src/render/iso/layers/items.ts`, 23 › Draw order and › Performance.

## Gates

lint, typecheck, interface:check, docs:check; the items unit tests, the T-940 unit test and `iso/items-stockpile` unchanged; a world hash check (the event must not change the simulation), so CI's `npm test`.
