# T-1134 — The workshop panel says "Orders (5)" and shows 3, with nothing for the rest

**Closed:** 2026-12-12, in da1128e6.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 6 · **Size:** XS · **Needs:** — · **Status:** open

## Why

The workshop panel's order list (`src/ui/panels/orders.ts`, under `ui.workshop.orders`) shows the orders that fit in `WORKSHOP_ORDER_ROWS` and stops at the first one that doesn't fit whole. On the forge in `played-halls` the rule says "Orders (5)", three orders show, and the rows below are blank (`c02-forge-panel.png`). Blank space under a short list reads as "that's all"; the player can't tell that two orders are hidden or that `[o]` shows them.

## What to do

- When an order doesn't fit, use the last row for a line that names what's hidden and the key: "+2 more: [o] its orders". It can be clicked, as the order rows are.
- Or shorten each order to a single row in this panel (cut with `»`; the tooltip shows the whole), so that more orders fit.
- Decide in 24 § Workshops.

## Tests

Unit: a workshop with five orders whose rows fill the area shows the "+N more" line, and a click on it opens the workshop's orders.
