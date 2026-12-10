# T-1087 — Workshop recipe cards' input icons are small and grey, wooden inputs too

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the Workshop panel's recipe cards the inputs' icons are drawn a cell square in a dim grey, so a log, a block and a bar look alike; an input of a named wood ("oak log") keeps the grey instead of its wood's brown, while the output's picture is large and coloured. The card says less in pictures than its words do.

- Screenshot: `out/golden/iso/gui-workshop.png`, `out/gui/c6.png (a zoomed crop)` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, Look (`k`) on a carpenter's workshop and `Enter`; or see the picture golden.

## What to do

- Draw each input's icon two cells square as the output's, in its material's colour when the recipe names one, and in the value colour's greys only for "any wood"-style inputs (24 › Marks, Icon).

## Tests

Unit: a recipe card's input icon is 2 × 2 and, for a named material, its cell's colour is the material's. `iso/gui-workshop` re-recorded and named.
