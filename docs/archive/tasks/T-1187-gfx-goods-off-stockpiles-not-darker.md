# T-1187 — The reference fortress's carpet of goods lies mostly off its stockpiles, so the darker stockpile goods barely show there

**Closed:** 2026-12-14, in 7dca5ced.

**Source:** T-1182 (option D, built on branch `t-gfx-items`) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

T-1182's decision drew the goods a step darker (`ISO_STOCKPILE_GOODS_SHADE`, 0.66) **on stockpile tiles only**, not every item, so that dropped tools and goods elsewhere keep their look. The mock-ups (option B, D) darkened every item, and the play-test's views were taken over fields its notes called stockpiles.

Checked on the reference fortress (`test/fixtures/reference-fortress.deepholm`, level 27, x 22–86, y 53–92, the shops and the wagon): 2,296 tiles hold items, and only 274 of them are stockpile tiles (13's `stockpileAt`): eleven small patches of 5 × 5 or 6 × 4. The "stockpile field by the farms" (x 15–35, y 0–20) has no stockpile tile at all: the barrels, blocks and logs there lie where they were dropped. So in the play-test's views the goods are as bright as before; only the patches go darker, and the dwarves there are set off by their ground shadow alone (the other half of T-1182). Pictures: `out/t-gfx-items-shots/t1182-sheet-farms3.png` (no change but the shadows), `t1182-sheet-stock3.png` (a patch darker, the goods round it not).

## What to do

Pick one:

- **A.** Keep it to stockpile tiles (as built). A fortress that stores its goods shows a dark carpet; one that leaves them lying shows them bright, which also says "these are not stored".
- **B.** Every loose item on the floor a step darker (the mock-ups' B): the carpet goes dark wherever it lies; dropped tools and a lone item read a little less well.
- **C.** Stockpile tiles and any tile with more than one thing (a heap): a lone dropped thing keeps its look, a heap of goods goes dark.

The rule is one test in `items.ts` (`onStockpile` in `drawItems`); B or C is a one-line change plus the spec sentence in 23 § Graphical mode › Items and goldens.

Play-test 11 adds: **coal on a stockpile is a black disc** (`reports/audits/2026-12-14-playtest-11.md`, notes). Coal is `coal_black` (#202020); 0.66 of it is near black, and a lump of it reads as a hole in the floor (`y05-d90-shops-z3-day-frames/025.png`, the stockpile on the left).

## Mock-ups

Drawn by the game: `node test/mockups/t1187/run.mjs` on branch `t1187-mockups` (not for master). Each option is a Vite transform of `src/render/iso/layers/items.ts`; the game code is unchanged. The pictures are in `out/t-gfx-looks-shots/t1187/`, and the contact sheet is `out/t-gfx-looks-shots/t1187-sheet.png` (Now, B, C, D). Rows 1–4 show the reference fortress (`test/fixtures/reference-fortress.deepholm`, level 27): the workshops and their stockpile patches at zoom 1 at 8 a.m., the patch at x 41–45, y 75–79 at zoom 2, the goods by the farms (on no stockpile) at zoom 2, and the patch at 9 p.m. at zoom 2. Rows 5–6 show play-test 11's `pt11-a` on day 90 (the save copied under `test/mockups/t1187/saves/`): its workshop hall's stockpile with two lumps of bituminous coal, at zooms 2 and 3.

- **Now (A: stockpile tiles only, as built).** The patches go dark and the goods round them stay bright. In the farm field (no stockpile) the carpet is as bright as before T-1182. The coal on the hall's stockpile is two black discs.
- **B. Every loose item at 0.66.** The whole carpet goes dark wherever it lies. In the farm field the dwarves stand out better, which was T-1182's aim, and at night the field turns into a dark mass. A lone dropped tool loses some of its read, and coal is as black as now.
- **C. Stockpile tiles and heaps** (more than one thing on the tile, or a pile of one thing). In the reference fortress nearly every tile off the patches is a heap or a pile, so C looks almost the same as B there. Only lone things keep their look. *Cons:* a rule the player cannot see: why is this barrel dark and that one not?
- **D. A, with dark goods kept off the black.** An item as dark as a creature that takes a rim (`rimColor`: luminance under `CREATURE_RIM_LUMINANCE`, which takes in coal and charcoal) is not shaded on a stockpile. It also gets a lit rim wherever it lies, as a dark creature does. The coal reads as grey-rimmed lumps on the stockpile; everything else is as Now.

**Recommendation: D.** Keep the stockpile-only rule: stored goods look stored, and goods lying about are bright, which says "not stored yet". A real fortress hauls its goods onto stockpiles, so the reference fortress's unstored carpet is the odd case. Add the rim for dark goods: it fixes play-test 11's coal on and off stockpiles. It uses the rim the raster and canvas backends already draw for creatures, so it adds no new op. The rim part goes as well with B or C if the owner prefers either.

## Decision (2026-12-14, orchestrator)

**D.** Keep the stockpile-only shade. Dark goods such as coal (colour luminance under `CREATURE_RIM_LUMINANCE`, as `rimColor` decides for creatures) are not shaded on a stockpile and get a lit rim wherever they lie, using the sprite op's `rim` the backends already draw for dark creatures (no new op).

## Progress

Built on `t-gfx-items` (items layer's `onFloor`, the sprite op's `rim`); test `test/unit/render/iso/t1187-t1199-items-on-floor.test.ts`. No golden moved (none draws coal or charcoal). Before/after: `out/t-gfx-items-shots/t1187-before-after.png`.

## Spec

23 § Graphical mode › Items (the stockpile goods' sentence).
