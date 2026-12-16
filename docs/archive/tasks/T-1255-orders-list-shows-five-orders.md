# T-1255 — Orders shows five orders at a time in a big fortress

**Closed:** 2026-12-16, in e4644fe77.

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

## Decision

Graphics mode only; glyph mode keeps its rows (it already had one row an order) and gains the page keys.

- **One row per order.** An order's card is one row: its output's picture one cell square, then its row's words, cut with `»`. The tooltip holds the whole row and its inputs by name. The tone edge (brass, grey, red) stays. The input pictures go: they were the third row, and the tooltip names them. The selected order's card shows its whole row, wrapped under itself (a study's points, a long "waiting for").
- **Standing orders fold** to their rule's line ("Standing orders: all on ►" or "2 off ►"); a click shows the six switches ("Standing orders ▼") and folds them again. They were click-only before, so no new key. It opens folded.
- **`PageUp` `PageDown`** move the selection by the orders in view less one, in both modes.
- Not done: letting Orders cover the corner boxes (it would be the one panel to do so), and a `/` filter (a separate feature; with about 20 in view it is less needed).

At 1920 × 1080 the 35-order fortress shows 18 orders at once (was 5); the test's fortress shows 23.

## Progress

- Done: `orders.ts` (`orderLine`, the fold, the page keys); strings; `panels.md` § Orders. `test/e2e/graphics-workshop-orders.spec.ts` expects one-row cards.
- Tests: `test/unit/ui/graphical/t1255-orders-many-at-once.test.ts` (12 or more in view, one row each, the selected one whole; PageDown/PageUp; the fold; glyph mode). Fails without the change. `t1169-orders-cards.test.ts` B, `t966-gui-panels.test.ts` and `t1079-gui-panel-toggles.test.ts` now expect one-row cards and folded standing orders.
- Goldens: `iso/gui-studies-orders` (the study's order a one-row card, the standing orders folded) and `iso/gui-studies-add-order` (at 1280 × 800 Add order opens straight onto all the recipes, too tall to lay over, and now keeps its place beside the map as the Find filter narrows it, per T-1254's rule).
- Screenshots: `out/t-pt16-panels-shots/orders-before.png`, `orders-after*.png`.
- Gates: lint, typecheck, docs:check, strings:check, interface:check clean; local render/ui/golden 3094 passed; CI run 49822362934 green (e2e: 64 passed).
