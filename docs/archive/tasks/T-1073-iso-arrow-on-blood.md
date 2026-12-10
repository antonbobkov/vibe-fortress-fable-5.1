# T-1073 — Spent arrows on a blood stain read as a fallen body

**Closed:** 2026-12-10, in a958b355.

**Source:** T-1067 (the graphics play-test of 2026-12-10, [report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The "red smear with a stick" the play-test took for a fallen dwarf (`out/t-gfx-playtest-shots/pf-raid-zoom4-frames/080.png`, `pf-raid-close-frames/080.png`) is spent arrows lying on a blood stain, no body on the tile. At zoom 3 and 4 the arrow's long shaft on the red stain reads as a body and its weapon, and the player looks for a casualty that is not there.

## What to do

- Draw a spent arrow or bolt on the ground small and plainly an arrow (a thin shaft with its fletching, at an angle by tile hash), and let the stain show past it, so it never reads as a lying figure.

## Tests

Unit: the ground picture of a spent arrow is at most a few pixels wide across its shaft and draws its fletching. A graphics golden with arrows on the ground re-recorded and named.

## Decisions (made in the work)

- The ground picture of a spent arrow or bolt is a new animation of its sprite, `strewn`, four frames lying four ways (rising or falling, head left or right), picked by the tile's hash (bits past the ones that pick the blood stain); the items layer draws `strewn` for a single item whose sprite has it. `idle` (the item's icon in the interface) and `pile` (a bundle) keep their pictures, so the interface's pictures do not move.
- A spent shot is a one-pixel shaft in its material (an arrow 13 px long, a bolt 10) under an outline at 0.35 opacity, so a stain or the grass shows past it; its steel head and its fletching (two pale vanes either side of the tail) are drawn in their own colours (an accent layer, lit by the tile's light only). The items layer now hands a frame with layers of its own colour the light step for them, as the other layers do (no other item picture has such layers).
- The golden: `iso/items-stockpile`'s showcase on the played fixture sets down four arrows and three bolts alone on the ground beside the existing rows.
