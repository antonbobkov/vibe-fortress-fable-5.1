# T-1005 — Items cached in the graphical map's static layers

**Closed:** 2026-12-08, in 769d4067.

**Source:** [T-940's work file](T-940-iso-items.md) · **Size:** M · **Needs:** T-940 · **Status:** open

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

## Decisions (made in the work)

- **The signal is a reader poll, not an event.** 13's `ItemCore` keeps a presentation-only generation, counted up by every change to what lies on a tile (an item placed or unplaced; a rewrite of its row, material, units, quality, holder, age, stuffing or rune; a container's contents; a load marks everything), and per chunk column the generation of its last change. `items.renderChangesSince(generation)` (13 § Interfaces › Reader) returns the chunk columns changed since a generation and the generation now. It is never saved, read by no rule and draws no random: no event joins the stream and no world hash moves (world-hash tests run locally, unchanged). A flag-only rewrite (forbid, reserve, owner, wear) marks nothing, since nothing drawn changes.
- **The poll.** `layer-cache.ts` gains `registerDirtyPoll(create)`: each `LayerCache` makes its own poll, run once a frame in `resolve()` before the layers are looked up; the items layer registers one that remembers the generation it last saw (a new reader or a new cache marks every column). Versions stay per chunk column, as T-935 made them.
- **Static where it is exact, moving where it is not.** Every iso golden is byte-identical to T-940's moving-only drawing. A tile's items go into the static layer, marked occluders so the renderer draws them again over a moving picture behind them, unless the static layer would draw them otherwise than the moving pass did; then they stay in the moving pass. They stay moving when one of their pictures moves (a rotten thing's flies); reaches out of its tile's diamond below its middle or to its right, onto tiles drawn after it whose floors would cut it (a first cut drew the logs' ends and sword tips cut off by the floors in front); stands up `OCCLUDER_RISE_PX` (4) or more above the diamond's top corner, as the buildings layer measures an occluder; shares its tile with a building, a tree, sapling or shrub, or a fluid (the item lies over them, as before); or lies beside a wall, a fortification, an undiscovered block, a tree or a building, in any of the eight neighbours so the answer holds at every turn (a static item redrawn over a creature behind it would be drawn over such a picture in front of it: a bed behind a tree did so in `iso/creatures-raid` before this rule). Overreach and rise are measured once per atlas frame and offset from its pixels.
- **The moving pass looks nothing up.** The static pass works out each moving tile's pictures (sprite, still frame or null for an animated one, colour before the light, offset) and keeps them by map and tile; the moving pass blits them with the tile's light. A cached layer is built again whenever its tiles' items change, so the kept pictures are those of the last build.
- **`SceneLayers.itemsIn`** ranks step 5 inline: no candidate list, no copy of a record, and an item's value asked only when another of the same kind competes with it. Its answer is unchanged (every render golden byte-identical).
- **The frame budget's *unmeasured* mark stays.** Building the frame's list is not within 3 ms on this machine even with the items layer off, so the mark is not replaced; the follow-ups below say what is left.

## Timings

The frame's draw list built 60 times, the median of the last 40, Node, this machine (shared with other agents, so each comparison is made within one process, alternating the items layer off and on), 1920 × 1080, zoom 3.

| Fixture | Items layer off | T-940 (moving every frame) | T-1005 |
|---|---|---|---|
| Reference fortress at (48, 77, 27), still | 6.8–11.0 ms | 17.1–19.4 ms | 10.7–11.8 ms (base 8.4–9.5 in the same run) |
| Reference fortress, one item moved a tile each frame | 8.4–9.3 ms | 21.4–21.5 ms | 13.1–13.8 ms (its chunk column built again every frame) |
| Played fixture at its wagon (45, 93, 27) | 1.9–2.2 ms | 2.5–2.6 ms | 1.9–2.1 ms |

The items layer's cost on the reference fortress falls from about 10–12 ms to about 1.6–3.3 ms. Of the 1,864 item tiles its first frame builds, 310 lie in the static layers and 1,554 stay moving (most reach past their tile or lie by a wall or a building); their pictures are not looked up again, but they are still sorted and covered as moving pictures. The moved item costs its chunk column's rebuild on every level drawn (about 3–4 ms), which per-level versions would cut.
