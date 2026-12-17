# T-1317 — "Barrel ≥30 · stocked (39)" while the still waits for an empty barrel; food rots outside barrels

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 8) · **Size:** S · **Needs:** — · **Status:** open

## Why

- Food stockpiles want barrels only when told (the Food preset sets "Barrels wanted 0"). Year 1 food rotted loose in the Everything pile: "!! 60 food will rot within 3 days…" came every few days for four years, with miasma from rotten dimcap and turnips.
- So I set Barrels wanted 15 on the first food pile, then 30 on a second one of 65 tiles (Summer Y2). From then: "A workshop is waiting for an empty barrel: every one holds something." while the Orders panel said "Ю ≥30 Barrel · stocked (39)" (`orders-year4.webp`). The order counts full barrels too; the food piles' barrels used them all; nothing anywhere says how many barrels are empty. I raised the order to 60 by guess.
- Drink fell to 40 several times with the brew order "stocked".

## What to do

- The Barrel (and Bag, Bin) keep-in-stock order counts empty containers: "Ю ≥30 empty barrels · 4 empty of 39". Or the stocks row says "39 (4 empty)".
- The Food preset asks for barrels (as many as its tiles, as the Drink pile does), or its line says "food here rots: add barrels [q]".

## Spec

- `docs/02-systems/13-items-and-storage.md` (stockpile presets, containers wanted), `docs/04-implementation/ui-screens/panels.md` § Orders (keep-in-stock counts for containers), § Stocks.

## Tests

- A unit test: 10 barrels, 8 holding food: a keep-in-stock 5 barrel order counts 2 and queues 3.

## Decision

A `maintain` order whose output is a container (barrel, pot, bag, bin, jug) counts only the empty ones, so it makes more when the food piles' barrels (food piles want barrels) fill up. Its line reads "stocked (5 empty of 9)". Checked with the food-pile barrel rule: the still's wait for an empty barrel now ends as the carpenter keeps empties in stock.

The three-year script's carpenter kept "20 barrels" in stock, a count that was seldom met; as twenty empties it doubled the second year's barrels and ran the logs out on twice as many days in the paired sweep. Its order now keeps 8 empties.

## Progress

Done on branch t-newplayer-fixes: outputFilter in src/systems/workshops/operate.ts, order status, spec 12, panels.md, test/unit/workshops/t1317-empty-barrels.test.ts; t585 expectation follows.
