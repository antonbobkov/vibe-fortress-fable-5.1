# T-1199 — Stones dug from a hall lie on its floor as hollow black outlines

**Closed:** 2026-12-14, in 7dca5ced.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 6) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

A stone is drawn in its material's colour (23 § Graphical mode › Items), and the floor of a freshly dug hall is the same rock. On it the stone's fill vanishes into the floor and only its dark outline is left: a scatter of empty rings, which read as holes, marks or a designation rather than as loose rock to haul.

- The new fortress's first hall (`pt11-a` in the browser, level 24, a sandy soil floor), by night: `out/t-playtest-11-shots/p05-night-halls-z3.png`, crop `k-stones-crop.png` at 2× of `p07-d14-halls-z3.png`. In the scripted fortress's hearth hall (`y04-d50-hearth-z3-night-frames/020.png`) the stones are grey on a warm-lit floor and read; it is the unlit hall of the same rock that loses them.

Every new hall looks like this until the stones are hauled, which in a young fortress is weeks.

## What to do

Mock-ups first (the first hall above at zooms 2 and 3, by day and night), then the owner or the orchestrator picks:

- **A.** A stone (and a boulder-like item) on a floor of its own material is drawn a lighting step lighter, so it stands up from the floor as a lit lump.
- **B.** Every loose item on a floor gets a small soft contact shadow under it, as creatures got in T-1182, which separates it from any floor.
- **C.** Keep it: the outline is enough, and hauled halls do not show it.

Glyph mode unchanged.

## Mock-ups

Drawn by the game: `node test/mockups/t1199/run.mjs` on branch `t1199-mockups` (not for master) loads two play-test 11 saves (copied under `test/mockups/t1199/saves/`) headless and draws them through the raster backend. Each option is a Vite transform of `src/render/iso/layers/items.ts` that only that option's server loads; the game code is unchanged. The pictures are in `out/t-gfx-looks-shots/t1199/`, and the contact sheet is `out/t-gfx-looks-shots/t1199-sheet.png` (Now, A, B, D side by side). Rows 1–4 show the browser fortress `pt11-a`'s first hall (level 24, sandstone, 14 stones) at noon of day 15 at zooms 1, 2 and 3, and at 11 p.m. at zoom 3. The hall is underground and unlit, so noon and night draw the same. Rows 5–6 show the scripted `pt11-a` on day 90: its slate workshop hall at zooms 2 and 3, with slate stones on the slate floor.

- **Now (C, keep it).** The stones are dark rings at every zoom. At zoom 1 they look like a scatter of holes; in the slate hall they look like chalk marks.
- **A. An item in its floor's own colour is drawn lighter** (its colour × 1.3 before the tile's light; the test compares the item's colour with the floor material's). Each stone becomes a pale lump with its outline, and it reads as loose rock at zooms 1–3, on sandstone and on slate alike. The rule covers any item of the floor's rock, such as a block on its own stone, not only raw stone. *Pros:* a one-test change in `drawItems`, with no new ops and no cost to the frame. Items on other floors keep their look. *Cons:* the stone is lighter than its rock "really" is.
- **B. A soft contact shadow under every loose item** (two black diamonds at 0.3, 18 × 8 and 12 × 5, a little below the item's anchor). The rings get a dark smudge at their foot and read a little more as objects, but the fill still vanishes into the floor. *Pros:* it grounds every item. *Cons:* on its own it does not fix the finding, and it adds two ops for every loose item. The reference fortress has 2,296 tiles of items, which matters for T-1115's frame budget.
- **D. A and B together.** This reads best close up at zoom 3. At zooms 1 and 2 it is hard to tell from A.

**Recommendation: A.** It fixes the finding alone, at zoom 1 too, with no frame cost and the smallest spec change: one sentence in 23 § Graphical mode › Items, "an item in its floor's own material is drawn a step lighter". Add B later only if the owner wants shadows under all goods.

## Decision (2026-12-14, orchestrator)

**A.** An item drawn in its floor's own colour is drawn lighter, at `ISO_OWN_FLOOR_ITEM_LIFT` (1.3) of that colour, worked out when the items layer is built (no new op, no frame cost). Builder's note under the decision: on a stockpile's tile the T-1182 shade (0.66) already sets goods apart from the floor, and lift and shade together (0.86) would draw the item back toward the floor's colour, so the lift applies off stockpiles only.

## Progress

Built on `t-gfx-items` (items layer's `onFloor`, `ISO_OWN_FLOOR_ITEM_LIFT`); test `test/unit/render/iso/t1187-t1199-items-on-floor.test.ts`. Seven graphics goldens moved, every changed pixel an item on a floor of its own colour (checked by re-running them with the lift at 1: none moved). Before/after: `out/t-gfx-items-shots/t1199-before-after.png`.

## Spec

23 § Graphical mode › Items.

## Tests

Unit (`test/unit/render/iso/`): a stone on a floor of its own material draws as chosen; graphics goldens with stones on rock floors move, glyph goldens and world hashes do not.
