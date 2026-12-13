# T-1148 — At Interface size 1.5 the camera bar, gauge and minimap cover a quarter of the map

**Closed:** 2026-12-13, in c019f237.

**Source:** [play-test 7](../../../reports/audits/2026-12-12-playtest-7.md) § 6 · **Size:** S · **Needs:** a mock-up for the owner (look change) · **Status:** done (branch `t1148-impl`)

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

## Decisions

- 2026-12-12, mock-ups (proposed, waiting for the owner; no game change yet). Sheet: `out/t1148-mockups-shots/large-text-sheet.png` in the main checkout, each picture alone beside it as `large-text-<option>-<window>.png`; made by `node test/mockups/large-text/run.mjs` on the branch `t1148-mockups` (not for master). Every picture is the fortress screen of `played-halls` at Interface size 1.5 on a 1280 × 800 and a 1366 × 768 window. "Covers" is the share of the map view under the boxes; at Interface size 1 today it is 9%.
  - **Now**: the boxes sized in cells grow with the text: 23% (1280 × 800), 22% (1366 × 768).
  - **A**: the boxes keep their Interface-size-1 size in pixels; the text in them stays large. The minimap 8 cells of 24 px (192 px, as 12 cells of 16 px at size 1, the same picture); the gauge's numbers and arrows and the camera bar's buttons at 1.5. Drawn by the game with only `GUI_MINIMAP_COLS` changed. 14%. The listed (b), `GUI_MINIMAP_MIN_COLS`, looks the same with a smaller picture.
  - **B**: one small keypad at the bottom right: turn, zoom and level buttons two a row, the level's number beside a button that folds the minimap out (as now) until clicked again. 5%.
  - **C**: auto-hide: a small tab in the corner at rest; with the pointer over the corner (or a click on the tab) the boxes slide out as in Now or A, and hide again a moment after it leaves. 1% at rest.
  - B and C are laid out from the game's own panels, buttons and numbers over the game's screen with the boxes off.
  - **Recommendation: A.** It shows everything the boxes show at size 1, at the size the owner already chose for them, while the numbers and buttons stay easy to read and hit; it is a small change (the minimap's cells follow the cell size). B and C save more of the map but hide the minimap and the level track behind a click or a hover. Settings' `Minimap` row already turns all three off, so no new Settings choice. With A, the test's N is 15%.
- 2026-12-13, the owner: "Pick a, spiral, keep quirk" — option **A**: at Interface size 1.5 the map's boxes keep the pixel size they have at Interface size 1, while the gauge's numbers, the arrows and the camera buttons stay at 1.5, and the minimap is 8 cells. To build (the test's covered share N = 15%).
- 2026-12-13, built (branch `t1148-impl`): the minimap is `GUI_MINIMAP_COLS` over the interface's scale, rounded, where the scale is a cell's CSS px over 16 (8 cells at 1.5, 6 at 2); the gauge and the camera bar keep their cells. The scale is in CSS px, not the Interface size alone, so a screen of twice the pixel density at Interface size 2 (whose grid is already at least 80 × 45 and whose boxes cover what they cover at size 1 on a standard screen) keeps the 12-cell minimap rather than one of half the size on screen. Measured on `played-halls` at 1.5: 22.8% → 13.8% (1280 × 800), 22.4% → 13.6% (1366 × 768). Folded into 24 § The minimap and the level gauge.
