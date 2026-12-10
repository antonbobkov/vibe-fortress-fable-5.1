# T-1086 — The standing orders' toggles read as green stripes

**Closed:** 2026-12-10, in 66a8e70e.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The Orders panel's standing orders (Harvest, Collect products, Butcher, Haul refuse, Rearm traps, Melt marked) are a column of toggles one under the other with no gap, each lamp a wide green bar in a black socket: on, they merge into a block of green stripes, and it is hard to tell which row a lamp belongs to, or that it is a switch. The last row is drawn on the panel's bottom frame.

- Screenshot: `out/gui/shots/1280x800/pf-p-orders-0.png`, `out/gui/c2.png (a zoomed crop)` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, load a fixture: main menu `[l]`, `[i]` import, choose `test/fixtures/played-fortress.deepholm`, `Enter`, press `o` and look at the panel's foot.

## What to do

- Draw the standing orders' switches as small lamps a cell wide with a blank row or a hairline between them, or as Settings draws its toggles; keep the last row inside the panel's frame.

## Tests

Unit: each standing order's `toggle` mark is at most two cells wide and no row of the list is the panel's last (frame) row.

## Decisions

- Each standing order's `[■]` is a toggle mark with the `switch` look (Settings' switch, two cells wide, a margin above and below so the six stand apart), its tooltip "Harvest: on". The box is no longer read as a key cap in graphics mode (that cap was the black socket).
- In graphics mode the order list is one row shorter, so the last standing order stands a row above the panel's bottom edge; the freed edge row may carry the panel's dim "S- is Shift" note, a word in a gap of the iron as on every panel. Glyph mode is unchanged.
- Test as decided: each standing order's toggle has the `switch` look (its picture at most two cells wide) and none is on the panel's bottom row.
- Spec: 24 › Graphical layouts (Orders) and › Marks (Toggle).
