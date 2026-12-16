# T-1258 — Orders open in a big fortress halves the frame rate, even paused

**Closed:** 2026-12-16, in e101f7a6c.

**Source:** play-test 17 (`reports/audits/2026-12-16-playtest-17.md`, finding 1) · **Size:** M · **Needs:** — · **Status:** open

## Why

At Silverstair (80 dwarves, about 35 orders over 15 workshops, Year 4), the map runs at 16.7 ms a frame with no panel open. With Orders open it runs at 33–50 ms a frame, **even paused**. Jobs open costs about the same. Stocks, Units and Military cost nothing. Measured in headless Chromium at 1920 × 1080, on the home level z26 at zoom 2, paused, 5 s each (`reports/audits/2026-12-16-playtest-17/orders-panel-open.webp`):

| Panel open | Frames in 5 s | Median | p95 | Over 33 ms |
|---|---|---|---|---|
| none | 300 | 16.7 ms | 16.8 | 0 |
| Orders (`o`) | 133 | 33.4 ms | 50.0 | 56 |
| Jobs (`j`) | 189 | 33.3 ms | 33.4 | 28 |
| Stocks, Units, Military | 300 | 16.7 ms | 16.8 | 0 |

A 4 s CPU profile with Orders open: `countAll` (items search) 1232 ms, `matches` 469 ms, `with` (core readers) 364 ms, `inputLack` (`src/ui/messages.ts`) 186 ms, `forEachOfTypes` 89 ms. Orders draws a "waiting for" line for each waiting order (`src/ui/panels/orders.ts` lines 138, 777 and 1328 call `inputLack`). Each call counts the fortress's items again, so every frame it recounts the stock once per waiting order. Nothing changes between frames while the game is paused.

Orders is the panel a big fortress lives in, and the drop is felt: a pan or a scroll with Orders open stutters. Bisecting the saves showed the slowdown began with the first save made with Orders open; every earlier save measures 16.7 ms flat.

## What to do

- Work out the panel's waiting lines (`inputLack`, the counts behind "waiting for X (n)") once per sim tick, or when the items change, not once per frame. Paused, they should be worked out once.
- Look at Jobs the same way: its block lines may count items per frame too.
- Keep the text exactly as now.

## Spec

- None. `docs/02-systems/24-ui-and-input.md` § the frame budget (if one is named) may gain a line that panels draw from cached counts.

## Tests

- A unit test: drawing Orders twice with no tick between calls the items count once per order, not twice.
- A perf probe on Actions: Orders open at a fortress of 80 dwarves and 35 orders keeps the median frame at 16.7 ms paused and at 4×.

## Decision

- **Orders keeps each order's status while the world's stamp holds** (`PanelContext.worldStamp`: the tick and the count of commands applied, so a command given while paused, a forbid say, is seen at once). One frame asked an order's status three or four times (its row, its colour, the selected card, the Jobs panel's waiting rows); paused, it is now worked out once.
- **13's `countMatching` (`countAll`) narrows its scan as `countAvailable` does**: one item for an `itemId` filter, the items of the candidate types for a type-bound one, nothing for a melt mark none carries. The counts are the same; the "reserved at" search called it per reserved item over every item of the fortress. This keeps 4× at 16.7 ms too, where the stamp changes every frame.
- Jobs needed nothing of its own: its cost was the Orders waiting rows.

## Progress

- 2026-12-16: done. `test/unit/ui/t1258-orders-count-once.test.ts`. Measured in headless Chromium, 1920×1080, graphics, `pt16-spring26.deepholm` (60 dwarves), 5 s a panel: paused, Orders median 33.3 ms before, 16.7 after; Jobs 16.7 ms with p95 33.4 before (33.3 median in an earlier glyphs run), 16.7 and p95 16.8 after. Every panel key (s u m d b z l n t c p e a k f y o j) checked: only Orders and Jobs went past 16.7 paused. A paired run back to back on the same busy machine: paused Orders 33.4 → 16.7 ms (47 of 126 frames over 33 ms → none of 291), Jobs 33.3 → 16.7; at 4× Orders 50 → 16.7 and Jobs 50 → 16.7 median. Numbers in `out/t-pt17-ui-shots/before|after/` and `paired-before-after.txt`.
