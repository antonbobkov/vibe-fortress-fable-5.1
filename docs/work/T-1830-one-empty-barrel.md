# T-1830 A stockpile keeps one empty barrel, not many

**Source:** the owner, 2026-12-27: "For stockpiles: don't put too many empty barrels. Just one extra empty barrel at a time. I.e. if stockpile has enough stuff to fill out 5 barrels, have 6 barrels total: only one extra empty one".

Today a stockpile fetches as many barrels as its wanted number says (`StockpileStore.defaultBarrels`, `requestContainers` in `src/systems/items/hauling.ts`), full or not.

## Done when

A stockpile has as many barrels as its goods fill, and one empty one; the wanted number is the most it may have.
