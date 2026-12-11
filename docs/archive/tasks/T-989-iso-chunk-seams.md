# T-989 — Wide static pictures across a chunk seam of the graphical map

**Closed:** 2026-12-08, in 147c957e.

**Source:** [T-935's work file](T-935-iso-terrain-renderer.md) · **Size:** S · **Needs:** T-939, T-941 · **Status:** open

## Why

The renderer draws each level's static pictures as one cached layer per chunk column, the chunks in painter's order of their nearest corner (`u + v`, then `u`). For the terrain this is exact: a block covers at most its own diamond's column, and two tiles of different chunks that overlap on screen are always drawn in painter's order. A static picture wider than its tile (a tree's crown, a wide workshop piece) can reach across the seam into the next chunk's tiles of the same screen row; where the tile beyond the seam is drawn first in painter's order but its chunk is drawn after, the tile's picture covers the wide one where it should be covered by it.

## What to do

- Once trees (T-941) and buildings (T-939) draw, look at the seams on the iso goldens and in the game at every turn.
- If it shows, either draw a wide picture's part beyond its chunk in the neighbouring chunk's layer, or move wide pictures into a per-level pass drawn after the chunk layers in painter's order (as the moving pass is); measure the cost against the frame budget.

## Files

Owns: `src/render/iso/renderer.ts` (the chunk order and the layer build).

## Gates

lint, typecheck, docs:check; a unit test with a wide static picture on a seam; every file under `test/golden/render/` byte-identical.

## Decisions (made in the work)

- **Looked at.** A diagnostic over the reference fortress (four centres) and the played fixture (four centres), each at every turn, 1920 × 1080, zoom 3, found no pair of standing static pictures of two chunks overlapping where their chunks draw them against painter's order (hundreds of cross-chunk overlaps a view, all in order). The floors were the only seam that showed: the next chunk's floor cut a workshop's edge; T-1026 draws every chunk's flat pictures before every chunk's standing ones, which ends it.
- **Why it cannot show for terrain, buildings and plants.** The chunks of a level are drawn in painter's order of their nearest corner; two tiles of different chunks drawn against painter's order are either side by side on one row (a tile apart, neither in front of the other) or on different rows at least three half-tiles (48 px) apart. A static picture that reaches at most 24 px (`STATIC_REACH_PX`, three quarters of a tile) to either side of its anchor never overlaps another such picture 48 px away. Every `tile:`, `building:` and `plant:` sprite keeps within it (at most 20 px), and a unit test holds every frame of them to it, so new art that reaches further fails.
- **Wide items move.** An item picture that reaches further (a corpse of a mammoth, a magma wyrm or a vault warden lies up to 37 px wide; a dead dwarf's pike 28) is drawn with the moving pictures, in painter's order across any seam. No per-level pass for wide pictures and no copy into the neighbouring chunk's layer was needed.
- **Tests.** `t989-chunk-seams`: at every turn, the inverted pairs of a 1280 × 960 view of the flat test world are side by side on a row or at least `2 × STATIC_REACH_PX` apart; every terrain, building and plant frame keeps within `STATIC_REACH_PX`; a wide corpse on a seam is drawn with the moving pictures and a wolf's in the static layer.
