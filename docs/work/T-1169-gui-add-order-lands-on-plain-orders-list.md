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

## Mock-ups

Drawn by the game itself: `node test/mockups/t1169/run.mjs` loads `test/fixtures/played-halls.deepholm` in graphics mode on a 1280 × 800 window at Interface size 1 and 1.5. It opens Carpenter's workshop #1, which has five orders (Chair, Table, Bucket, Bed (straw), Barrel), then presses `[n]`, `↓` (Buckler) and `Enter`. Each option is a Vite transform of `src/ui/panels/orders.ts` that only that option's server loads. The game code is unchanged. The pictures are in `out/t1169-mockups-shots/`, with `sheet.png` showing Before (Add order), Now, A, B and C side by side, one row per Interface size.

- **Now.** `Enter` lands on the Orders list: one text row per order, with a 1-cell picture in the margin and the first order selected. `[o] its orders` lands on the same list.
- **A.** `Enter` goes back to the Workshop panel, as `Esc` does, so the recipe cards stay in place. With more orders than its three Orders rows hold, the rows read "+4 more: [o] its orders", then the newest orders, with the new one lit brass. Without that change the new order would be hidden under "+N more". The status row still says "Ordered: x1 Buckler · Carpenter's workshop #1". *Pros:* the smallest change; `Enter` and `Esc` agree; the player stays at the workshop to add more orders. *Cons:* `[o] its orders` and the main `o` still show the text list. At Interface size 1.5 the panel shows only two or three recipe cards, and the Orders rows show two orders.
- **B.** `Enter` lands on the Orders list as now, but each order is a card like a recipe card: the output's picture two cells square, the row's words, and the inputs' pictures under them. The card edge is brass for an order that is queued or in progress, grey for one that is stocked, and red for one that is waiting. The new order is selected (now the first one is). This applies to the whole-fortress list too (`B-all-orders-*.png`). *Pros:* every Orders view matches the workshop's cards. *Cons:* the player still leaves the workshop after each order. A card takes three rows instead of one: at 1280 × 800 and Interface size 1.5 the list shows three orders, where it shows six now. The fortress-wide list shows seven orders instead of about 25.
- **C.** A for the workshop's `Enter`, B for the Orders panel (`[o] its orders`, `o` from the map). *Pros:* no path from a workshop shows the text list, and adding orders keeps you at the workshop. *Cons:* the most work, and it carries B's shorter list, which matters only in the Orders panel, where scrolling is expected.

**Recommendation: C.** A alone fixes what the owner saw while adding orders. B makes `[o]` and the fortress list look like the rest of graphics mode. Together they remove every jump from cards to text. If only one is done, do A: it is the smaller change and the path the owner reported.
