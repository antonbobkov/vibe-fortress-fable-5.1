# T-1255 — Orders shows five orders at a time in a big fortress

**Source:** play-test 16 (`reports/audits/2026-12-16-playtest-16.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open (decide)

## Why

Silverstair (year 3) has about 35 work orders over 15 workshops (and "Any workshop"). In graphics mode at 1920 × 1080, Orders is laid over the map and ends two rows above the camera bar, at about y 620 of 1080. Inside it, the list gets about 22 text rows. The selected order's detail (six rows) and the six standing orders take the rest. Each order takes three rows (the order on two lines, its inputs' icons on a third), and each workshop adds a heading row. So the list shows five orders at a time (`reports/audits/2026-12-16-playtest-16/orders-five-at-a-time.webp`).

Finding my table order meant pressing `↓` about 40 times and reading each page. `PageDown` did nothing, and the wheel moved the list slowly. The orders I added (fine meal ×16, barrel ×11, table ×3, chair ×3) were at the very end, under "Any workshop", after every workshop's standing orders.

The bottom 40% of the screen stays map, behind the camera bar and the minimap. Stocks and Units have the same height limit but one row per entry, so they show about 23.

## What to do

Decide some of:

- **One row per order** when it fits: "≥14 Weave cloth · waiting for thread (2)" on one line, with the input icons at the line's end, or only on the selected order.
- **Fold the standing orders** to one line ("Standing orders: 6 on") that opens on `Enter`, as they rarely change.
- **`PageUp`/`PageDown`** in the list, as other long lists take them, and a filter (`/`), as Stocks and the Log have.
- **Let Orders run to the screen's foot** and hide the camera bar and minimap while it is open, since the player is reading a list, not the map.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Orders (o) (its rows, keys and the standing orders block).
- `docs/02-systems/24-ui-and-input.md` § Fortress screen layout, only if the panel may cover the boxes.

## Tests

- A UI test at 1920 × 1080 with 35 orders: Orders shows at least 12 of them at once.
- If `PageDown` is added: it moves the cursor a page and the page scrolls with it.
