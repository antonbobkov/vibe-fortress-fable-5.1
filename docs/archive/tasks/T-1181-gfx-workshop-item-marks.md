# T-1181 — A workshop standing on goods wears an orange diamond on every tile

**Closed:** 2026-12-13, in 625eb3de.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 3 · **Size:** S · **Needs:** nothing; option picked · **Status:** open

## Why

23 § Items: on a building's tile the building is drawn over the tile's items, and "a small mark over the building says they lie there" (`mark:items`, a diamond in the top item's colour at the tile's front corner). The rule is made per tile. A workshop is nine tiles, and a workshop built in a stockpile (or whose inputs are brought to it) has goods on most of them, so it shows up to nine orange-brown diamonds in a grid.

- **Reference fortress:** the carpenter's and the craftsdwarf's workshops stand in the stockpiles by the wagon. Each reads as a grey flagstone square with a diamond on every tile and a small bench in the middle; the diamonds are the brightest thing on it (`out/t-playtest-10-shots/x-carpenter-z4-frames/000.png`, `x-forge-z4-frames/000.png`, zoom 4; `c09-ref-shops-z3-frames/030.png`, zoom 3).
- The workshop's own pieces (the bench, the anvil, the trough) are small on its floor, so the marks compete with them, and a player looking for "which workshop is this" reads dots.

## What to do

Mock-ups first, then the owner picks:

- **A.** One mark per building, at the front corner of its footprint's front tile, when any of its tiles has items (Look and the workshop panel list them).
- **B.** No mark on a workshop's tiles: a workshop's goods are its inputs and outputs, which its panel shows. Keep the mark for furniture, statues and doors (one tile each).
- **C.** As today, but the mark is drawn at half the alpha on a workshop.

Glyph mode unchanged.

## Spec

23 § Graphical mode › Items (the `mark:items` sentence).

## Tests

Unit (`test/unit/render/iso/`): a 3 × 3 workshop with items on all nine tiles draws one `mark:items` (A) or none (B); a chair on a tile with an item still draws its mark. Graphics goldens with workshops in stockpiles (`iso-reference-*`) re-recorded and named.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1181/run.mjs` (branch `t1181-mockups`, not for master) loads `test/fixtures/reference-fortress.deepholm` and draws its workshop row by the wagon with the iso renderer at 1280 × 800, zooms 1 to 4. Each option is a Vite transform of `src/render/iso/layers/items.ts` that only that option's server loads; the game code is unchanged. Pictures in `out/t-gfx-heap-shots/t1181/` (`t1181-<option>-<view>.png`), one labelled sheet per zoom (`t1181-sheet-shops-z1.png`, `-shops-z2`, `-shops-z3`, `-carpenter-z4`: Now, A, B, C, the middle 640 × 400 of each).

- **Now.** Every workshop tile that goods lie on has its orange diamond: at zooms 2 to 4 the carpenter's, the craftsdwarf's and the forge read as grey squares with a grid of dots; the dots are the brightest thing on them.
- **A. One mark per building**, at the front corner of its footprint's front tile (the tile nearest the viewer at the camera's turn), in the colour of the first top item found from the front, when any of its tiles holds items. *Pros:* the workshops read as their floor and pieces; the player still sees that goods lie there; furniture (one tile) keeps its mark as now. *Cons:* the mark no longer says which tile; a building's mark depends on other tiles' items, so a change of items on one tile must redraw the front tile's chunk too (a footprint can cross a chunk edge).
- **B. No mark on a building of more than one tile.** *Pros:* the cleanest workshops; nothing to keep in step. *Cons:* goods left on a workshop's tiles (a stockpile under it, a stuck haul) are invisible on the map; only Look and the panel tell.
- **C. Half alpha on a building of more than one tile.** *Pros:* the smallest change. *Cons:* still nine dots, only fainter; at zoom 2 they still pattern the floor.

**Recommendation: A.** It removes the grid of dots that hides what the workshop is, and keeps the one fact the mark is for (goods lie here). B is a fine second if the owner would rather the map not say it at all.

## Progress

- 2026-12-13, branch `t-gfx-items`: option A built. `items.ts`'s `drawItemsOver` marks a workshop standing on goods once, on its front tile (the nearest the viewer at the turn), in the colour of the first goods found from the front; a 1 × 1 building keeps its mark. `buildings.ts` gives `footprintOf` (the footprint as it stands, cached). The cross-chunk catch: the items dirty poll also redraws the items of a chunk across the edge where a building spans it (`markAcross`). Tests: `t1181-workshop-mark.test.ts` (every turn, back tile only, colour, none, a chair, across a chunk edge, cached against fresh). Pictures: `out/t-gfx-items-shots/t1181-sheet-*.png`.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option A**: one item mark per building, on its front tile.
