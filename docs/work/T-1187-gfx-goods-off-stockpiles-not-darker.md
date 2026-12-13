# T-1187 — The reference fortress's carpet of goods lies mostly off its stockpiles, so the darker stockpile goods barely show there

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

## Spec

23 § Graphical mode › Items (the stockpile goods' sentence).
