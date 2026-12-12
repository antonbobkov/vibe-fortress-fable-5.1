# T-1148 — At Interface size 1.5 the camera bar, gauge and minimap cover a quarter of the map

**Source:** [play-test 7](../../reports/audits/2026-12-12-playtest-7.md) § 6 · **Size:** S · **Needs:** a mock-up for the owner (look change) · **Status:** open

## Why

The minimap (`GUI_MINIMAP_COLS`), the level gauge (`GUI_GAUGE_COLS`) and the camera bar are sized in interface cells (24 § The minimap and the level gauge). At Interface size 1.5 on a 1280 × 800 window (53 × 33 cells), the cells are half as big again, so the three boxes are too. Together they take about 480 × 430 px of a 1280 × 704 px map, roughly a quarter of what the player sees (`lt-03-fortress-1.5.png` in `out/t-playtest-7-shots/`, against `lt-00-halls-1x.png`).

Large text is for reading, and the map's tiles do not grow with it (Graphics zoom sizes those). So the player who picks 1.5 loses a quarter of the map to bigger boxes they did not ask to grow. The boxes already shrink, down to `GUI_MINIMAP_MIN_COLS`, when the map view is too small. The large-text grid never triggers that.

## What to do

Show the owner mock-ups first (memory: mock-ups before look changes). Options:

- **(a)** Size the minimap and gauge in screen pixels (as at Interface size 1) on the large-text grid. Keep the camera bar's buttons and the gauge's numbers at the text size so they stay easy to hit and read.
- **(b)** Use `GUI_MINIMAP_MIN_COLS` on the large-text grid.
- **(c)** A Settings choice. Settings' `Minimap` row already turns all three off.

Record the pick in 24 § The minimap and the level gauge.

## Tests

Unit (graphics): at 1280 × 800 and Interface size 1.5, the boxes together cover at most N% of the map view (the figure the owner picks), and the camera bar's buttons still answer clicks.
