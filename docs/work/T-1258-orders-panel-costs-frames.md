# T-1258 — Orders open in a big fortress halves the frame rate, even paused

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
