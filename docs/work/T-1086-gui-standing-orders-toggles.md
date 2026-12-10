# T-1086 — The standing orders' toggles read as green stripes

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The Orders panel's standing orders (Harvest, Collect products, Butcher, Haul refuse, Rearm traps, Melt marked) are a column of toggles one under the other with no gap, each lamp a wide green bar in a black socket: on, they merge into a block of green stripes, and it is hard to tell which row a lamp belongs to, or that it is a switch. The last row is drawn on the panel's bottom frame.

- Screenshot: `out/gui/shots/1280x800/pf-p-orders-0.png`, `out/gui/c2.png (a zoomed crop)` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, press `o` and look at the panel's foot.

## What to do

- Draw the standing orders' switches as small lamps a cell wide with a blank row or a hairline between them, or as Settings draws its toggles; keep the last row inside the panel's frame.

## Tests

Unit: each standing order's `toggle` mark is at most two cells wide and no row of the list is the panel's last (frame) row.
