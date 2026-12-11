# T-1036 — Graphics: a blood stain shows under the items on its tile

**Closed:** 2026-12-09, in 26db135c.

**Source:** [T-1014's work file](T-1014-effects-floor-slot.md) › Decisions · **Size:** S · **Needs:** T-1014 · **Status:** open

Presentation only.

## Why

T-1014 draws a blood stain at the ground's place in the moving pass, so it lies under the creatures on its tile. A tile's items are usually a static picture of its chunk's layer, drawn before every moving picture, so a stain in the moving pass would cover them: the stain is still hidden while an item lies on its tile. A weapon dropped in a fight hides the blood under it.

## What to do

- Draw a stain where its tile's items are drawn: in the static pass, under the items, when they are static (the effects layer then marks the stain's tile render-dirty when a stain is made and when it goes, through a dirty poll of its own memory), and in the moving pass as now when they are moving (23 › Items says when).
- Or draw the tile's static items again over the stain (as an occluder is drawn again), if the caching task's draw list makes that cheap.

## Files

`src/render/iso/layers/effects.ts`; `src/render/iso/layers/items.ts` only for asking whether a tile's items are static.

## Tests

Unit: a stain under a dropped sword is drawn before the sword; it goes when its days are up, and its chunk is redrawn.

## Gates

lint, typecheck, docs:check; the unit test; every golden under `test/golden/render/` byte-identical; `iso/effects-volley` byte-identical unless a stain lies under an item. No sweep.
