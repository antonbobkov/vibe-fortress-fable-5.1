# T-1026 — More items in the static layers: floors before standing pictures

**Source:** [T-1005's work file](../archive/tasks/T-1005-iso-items-cached.md) · **Size:** M · **Needs:** T-1005 · **Status:** open

## Why

T-1005 puts a tile's items in the cached static layer only where that draws them exactly as the moving pass did. On the reference fortress 1,554 of the 1,864 item tiles in view stay moving, so items still add about 1.6–3.3 ms to the frame's build: most item pictures reach past their tile's diamond onto the tiles in front, whose floors the static layer draws after them and over them, or lie beside a wall or a building, whose redraw as an occluder the static layer cannot order against a static item. Buildings and plants share the first limit (a wide picture across a seam is T-989).

## What to do

- Build a chunk's static layer in two sweeps: the flat pictures of every tile (floors, ground overlays, still fluid surfaces) first, then the standing ones (blocks, items, buildings, plants) in painter's order, so a floor in front never cuts what stands behind it; or let an occluder's redraw carry the occluders in front of it.
- Then let an item that reaches past its tile, or stands up, lie in the static layer; keep the moving pass for the rotten heap's flies and the items over a building, a plant or a fluid.
- Measure the reference fortress's frame before and after; every iso golden unchanged, or each moved golden explained.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/layers/terrain.ts` (which pictures are flat), `src/render/iso/layers/items.ts`; 23 › Draw order and › Performance; graphical-mode.md § Map layers.

## Gates

lint, typecheck, docs:check; the T-935, T-940 and T-1005 unit tests; the iso goldens; world hashes unchanged.

## Decisions (made in the work)

- **Flat pictures first, across the whole level.** A layer marks its flat pictures with `ctx.flat(true)` (the terrain layer: floors, the ground under a plant or a boulder, the sky); the renderer keeps a chunk's flat pictures and its standing ones as two layers (`flat:<key>` and `<key>`) and lists every chunk's flat layer before every chunk's standing layer, so a floor in front never cuts what stands behind it, across a chunk seam too. Exact: anything standing on a level is above its floor plane and covers the floor wherever both project.
- **Every standing static picture is drawn again, clipped.** The occluder mark (`ctx.occluding`) is gone. For each tile with moving pictures the renderer takes the box their opaque pixels cover and draws again, among the moving ops, every opaque standing static op that is drawn after them (on the tiles of `order.ts`'s `REDRAW_REACH`: the row to its right and four rows in front, as far as a tall picture can reach it; and on its own tile in a later layer) and whose opaque box overlaps that box, keyed where it stands and clipped to the box (`SpriteOp.clip`, which both backends honour). Within the box everything is then in painter's order, and nothing outside it changes. A redraw that covered whole occluder sprites (as before) drew a wall, a tree or a static item over the static pictures in front of it wherever a creature walked behind it; clipping only to the box but redrawing only the occluders left rectangles of such pictures (seen in `iso/buildings`), so every standing picture is redrawn. A see-through op (alpha below 1: a fluid's surface, a planned building) is not drawn again, since it would darken itself; translucent pixels inside an opaque sprite (a tree's shadow, an ice wall) still blend twice within the box.
- **Items.** Static unless a picture of them moves (flies), reaches further to a side than `STATIC_REACH_PX` (T-989), or their tile holds a fluid (whose flowing surface is a moving picture). The overreach, rise and beside-a-raised-picture rules are gone; an item on a tree's, sapling's or shrub's tile is drawn by `drawItemsOver`, a static layer called after the plant, so it lies over the plant. On a building's tile the building is drawn over the items (the owner, after the first cut drew the items over the buildings and buried the reference fortress's tables, workshops and statues under barrels and logs: the buildings are what the player needs to see); 23 › Items says so now. The moving items keep the items' place, before the building. Items in a block's tile are not drawn, as the moving pass never drew them.
- **Golden moves**, all re-recorded with `npm run golden:update -- all` and looked at side by side (old | new crops in the work's scratchpad): `iso/buildings` (all six views), `iso/creatures-raid` (2), `iso/effects-volley` (3), `iso/fluids-brook` (4), `iso-surface` (2), `iso/items-stockpile` (the two reference-fortress views), `iso/marks-tools` (2), `iso/plants-woods` (3). `iso-halls`, the played-fixture views of `items-stockpile`, every `gui-*` golden and everything under `test/golden/render/` are unchanged. What moved, by cause:
  1. *Floors no longer cut standing pictures*: a building piece's or a boulder's 1 px outline over the floor in front of it, and at a chunk seam the floor of the next chunk over the edge of a workshop.
  2. *Redraws only within the moving picture's box*: before, a wall, tree or building drawn again for a creature or a moving item behind it was drawn whole over the pictures in front of it (water in front of a wall face in `fluids-brook`, a farm plot in front of a tree in `plants-woods`) and doubled its own translucent pixels (the trees' shadows in `creatures-raid` were darker); the static picture now keeps its place outside the box.
  3. *Buildings over their tile's items, always*: before, an item on a building's tile was drawn over the building unless the building was drawn again for a moving picture behind it, which on the reference fortress (items on most tiles) was nearly always; now the building always covers them, so a few items that showed on building tiles no longer do.
  4. *Items in painter's order*: an item that reached past its tile or stood up was drawn over every static picture; now a picture in front of it (a front item, a wall, a fluid surface) covers its reach, and a creature or fire behind a static barrel is covered by it.
  5. *More of what stands in front of a moving picture covers it*: saplings, shrubs, ramps, low building pieces and items in front, and tall pictures up to four rows in front; before, only blocks, tall buildings, trees and static items on the three tiles in front did.
- **Expectations changed.** `t1005-items-cached` "keeps with the moving pictures …": the barrel and the item by a wall are now static, the rotten heap still moving (exactly this task's change). `t935-renderer` "builds again only the layers of the chunk a tile changed in": the changed layers are the chunk's flat and standing layers, `['flat:1,1', '1,1']`. `order.test` "finds by the geometry the three occluders" becomes the `REDRAW_REACH` test (it holds the three, its row to the right and the tall pictures' rows, each drawn after the tile). `t939-buildings` "a static picture that rises above its tile is an occluder; a flat one is not" and the planned building's "not an occluder" line are removed, and `t941-plants`' recorded `occluding` flags are dropped: there are no occluder marks any more. `t941-plants` "a tree hides what is behind it": the stand-in creature is creature-sized (a 16 × 24 diamond) instead of an 8 × 6 one the tree does not overlap, since a static picture is now drawn again only where it overlaps.

## Timings

T-1005's method: the frame's draw list built 60 times, the median of the last 40, Node, 1920 × 1080, zoom 3; the item moved is T-1005's (the first item in the 7 × 7 square round the centre, row by row: (45, 74) → (46, 74) on the reference fortress, (42, 90) → (43, 90) on the played fixture). Base is `df1fca9d`; the two were alternated, two rounds of two each, on this machine (shared with other agents). Change is T-1004, T-1025, T-1026 and T-989 together.

| Fixture | Base | Change |
|---|---|---|
| Reference fortress at (48, 77, 27), still | 8.1–9.2 ms, 4,506 moving ops | 7.1–8.6 ms, 958 moving ops |
| Reference fortress, one item moved a tile each frame | 12.4–14.3 ms (9 layers built a frame) | 10.5–11.6 ms (1 layer built a frame) |
| Played fixture at its wagon (45, 93, 27), still | 1.95–2.14 ms, 302 moving ops | 2.07–2.29 ms, 300 moving ops |
| Played fixture, one item moved a tile each frame | 4.3–4.6 ms | 3.8–4.1 ms |

Of the reference fortress's 1,864 item tiles in view, 310 lay in the static layers before; now all but the rotten ones, those on fluids and the wide corpses do, and only 136 tiles have moving pictures. The moving ops fall to a fifth, which the canvas backend draws every frame (not measured here: T-968). The build itself falls less: the moving pass still visits every tile the cut shows (2,656 on the reference fortress) and asks each layer, which costs about 6 ms (the creatures layer's per-tile spatial lookups about 4.4 ms, the buildings layer's about 1.7 ms) — the follow-up `T-NEW-iso-moving-pass-tiles.md`; and a moved item's surface chunk takes about 4 ms to build again — `T-NEW-iso-chunk-build-cost.md`. On the played fixture the wider redraw (every standing picture on 15 tiles round each moving one, instead of the occluders on 3) costs about 0.1–0.2 ms. The frame budget (≤ 3 ms to build, 8 ms a frame) is not met, so its *unmeasured* mark stays.

After the buildings were drawn over their tile's items, one more run (same method): reference fortress still 7.9 ms (830 moving ops), one item moving 11.5 ms; played fixture still 2.6 ms, one item moving 4.3 ms — within the ranges above (the machine is shared).

## Gates run

lint, typecheck, content, strings, interface, docs; `npx vitest run test/unit/render/iso test/golden test/unit/items` (86 files, 346 passed); `world-hashes`, `world-hash-script`, `t176-seed-hashes` unchanged; CI `ci.yml` run 48228240165 on `t1025-iso-caching` green (checks, four unit shards, e2e 51 passed). After the buildings were drawn over their tile's items: 347 passed locally, CI run 48231395529 green (checks, four unit shards, e2e 51 passed). After merging master 12abb531 (overlays, accent and glow layers, the cut atlas; overlays on the ground lie in the flat layers, the clip applies to every layer of a frame): the iso goldens re-recorded, `test/unit/render` and `test/unit/ui/graphical` 537 passed, `test/golden` 72 passed, CI run 48237566431 green (checks, four unit shards, e2e 55 passed).
