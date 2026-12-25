# T-1577 — A caravan whose depot was broken can never trade at the one built in its place

**Closed:** 2026-12-24.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 2 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Wolfgate, Spring of Year 2. The Mountainhome's caravan stood at the depot when a raid broke it. The raid was over on day 7. The depot was built again in its place, and stood by day 10. [c] [t] answered "Refused: there is no trade depot" for the rest of the visit (picture 2 of the report). The caravan then left. The same happened to the Wildwood's caravan in Autumn of Year 1.

Since raiders wreck what stands outside (T-1563), this is common: both of the first two raids here came with a caravan at the depot, and both broke it.

## Why

The caravan keeps the id of the depot it came to (`src/systems/trade/index.ts`, the `atDepot` state). A new depot has another id, and the session asks for the old one.

## What to do

When the depot of a caravan is gone, it takes the next one that is built and that it can reach, as it does when it arrives without one. Until then it waits, and a line says so once: "The Mountainhome caravan has no depot to trade at: build another before it leaves."

## How to reproduce

Load `out/t-playtest-37-saves/B12-burn.deepholm`, let the raid end, [m] [1], build a depot at (53,50,z28), then [c] [t].

## Done when

A test breaks the depot under a caravan, builds another, and trades.

## Decision

Built as said ([20](../../02-systems/20-trade-and-caravans.md) § Movement, step 4, A depot lost). It is found out in the caravan's own tick, so an old save with a caravan at a depot long gone is put right too. `test/unit/trade/t1577-depot-lost.test.ts`.

- **It waits where it stands**, not at the edge, on the clock of its stay; a stay that ends with no depot costs no reputation, for the caravan had been received.
- **A second depot that stands already is taken at once**, with no line.
- **At least a day** is left of the stay at the new depot.
- The merchants' goods go back on a mule from where the depot stood, and the fortress's goods there are ordinary stock again.
