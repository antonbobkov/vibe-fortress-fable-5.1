# T-NEW — Items, piles, corpses and containers on the graphical map

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-iso-terrain-renderer · **Status:** open

Phase 3. Owns `layers/items.ts`; parallel with the other layer tasks.

## Why

What lies on the floor, by 23 step 5's choice of the top item ([23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) › Items).

## What to do

- `layers/items.ts`: the scene's top item by `item:<id>` and its chain, its material tint or its row's own colour, the pile for a stack of more than one, the small heap behind it for several items, a corpse as its species' fallen frame, a skeleton by body plan, a body part, a rotten tint with flies, a container's picture for what it holds.
- The generic heap (`item:generic`) and the generic pile (`pile:generic`) in `render/sprites/art/items-base.ts`; the category pictures (`item-cat:`) are the item art batches'.

## Files

Owns: `src/render/iso/layers/items.ts`, `src/render/sprites/art/items-base.ts`.

## Spec

Written: 23 › Items.

## Tests

Unit: a corpse beats a sword on the same tile (the scene's rule, drawn); a stack draws its pile; a named-colour row (soap) is drawn in its colour and a granite block in granite's. Golden `iso-stockpiles` (the reference fortress's stockpiles).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.
