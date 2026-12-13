# T-1169 — After Add order from a workshop, the game drops from the workshop's cards to the plain Orders list

**Source:** [UI sweep](../../reports/audits/2026-12-13-ui-sweep.md) § 1 (the owner's report: "UI for workshop is weird switching from graphics to text mode when adding new items to craft") · **Size:** S · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

In graphics mode the Workshop panel draws its recipes as cards: each recipe's picture two cells square, its inputs' pictures under it, brass edged or grey and locked (`panels.md` § Workshop). `[n] new order`, or a click on a card, opens Add order, which draws the same cards (§ Add order).

`Enter` there adds the order and closes the picker, and the sidebar lands on the **Orders panel's list for that workshop**, not on the workshop. That list is one text row an order ("≥60 Bed · in progress", "x1 Buckler · queued"), a 1-cell icon before each, and under it the order's detail and the standing orders' switches (`out/t-ui-sweep-shots/f73-workshop-order-added__1920x1080-s2.png`, `f36-workshop-orders__1280x800-s1.png`). To the player the panel has switched from the picture cards to text, which is what the owner saw. The same happens on the workshop's `[o] its orders`.

`Esc` from that list goes to the map (play-test 8, "Orders after Add order"); the Esc part is being fixed now by t-ui-small (Esc after Add order). This task is the look and where `Enter` lands.

## What to do

Mock-ups first (`test/mockups`, `out/`), then the owner picks:

- **A.** Add order opened from a workshop returns to the Workshop panel after `Enter`, as after `Esc`. The new order shows in the panel's Orders rows (they already list this workshop's orders, with "+N more: [o] its orders"). The status row's "Ordered: x1 Buckler · Carpenter's workshop #1" stays.
- **B.** Keep landing on the Orders list, but in graphics mode draw each order row as a short card like the recipe's: the output's picture two cells square, the count, name and status on its first line, its inputs' pictures under it.
- **C.** Both: A for the workshop path, B for the Orders panel itself.

## Spec

`ui-screens/panels.md` § Add order (where `Enter` lands from a workshop), § Orders (graphics layout, if B), § Workshop; 24 § Graphical interface › Graphical layouts.

## Tests

Unit (graphics, `import '@app/graphics-kit'`): from a workshop, `[n]`, `↓`, `Enter` leaves the sidebar on the workshop (A) and the order is in its Orders rows; or (B) the Orders list draws a card mark and a two-cell icon per order in graphics mode and the same text rows in glyph mode.
