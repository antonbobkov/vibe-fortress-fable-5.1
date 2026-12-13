# T-1172 — Labor manager: the cursor's line loses its priority on a narrow grid

**Closed:** 2026-12-13, in 838f6da3.

**Source:** [UI sweep](../../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** S · **Needs:** — · **Status:** open

## Why

The labor manager's second line names the cell under the cursor: `Vera Deepmark, Miner · Animal care: on · priority 5 · no skill`. On a grid narrower than about 64 columns it is cut with `»`, and the facts it is there to give go first:

| Window, Interface size | Grid | Line 2 | Line 3 |
|---|---|---|---|
| 1366 × 768, 1 | 85 × 48 | whole | `1 of 20 marked … Animal care` |
| 1920 × 1080, 2 | 60 × 33 | `… priority 5 · no »` | `1 of 20 mark» Animal care` |
| 1280 × 800, 1.5 (and 1366 × 768 at 1.5 or 2) | 53–56 × 32–33 | `… Animal care: on · priority »` (no number) | `1 of 20 marked Animal care` |

(`out/t-ui-sweep-shots/f12-labor-manager__*.png` / `.txt`.)

The priority number and the skill are what the player is checking when they move the cursor. The name, which the row already shows, is what should give way.

## What to do

Build the line from the end the player needs: the labor, on/off, priority, skill, then the dwarf's name and profession as room allows (or wrap it over two rows, since the screen has spare rows under the grid at every size). Keep "N of M marked" whole, and give the column label after it whatever room is left.

`ui-screens/labor-manager` section in `panels.md` (or wherever the screen is specified), with the wording settled there first.

## Tests

Unit: at 53 × 33 cells, the labor manager's cursor line contains the priority digit and the "N of M marked" text whole, in both display modes.

## Progress

Done on `t-ui-small2`. Row 2 keeps its order (who, then the cell); when it does not fit, the profession goes first, then the name is cut with `»`, then (fewer than `LABOR_INFO_WHO_MIN` cells left) the line is the cell alone; the whole line is the row's tooltip. The name column is never narrower than "M of M marked" + 1, so the count is whole (one labor column fewer scrolls in at 60 columns). 80 columns are as before. Not wrapped onto a second row: that would move the grid down a row on every screen.
