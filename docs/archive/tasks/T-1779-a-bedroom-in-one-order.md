# T-1779 — A bedroom in one order

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 8 (idea) · **Severity:** feature · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Some two dozen bedrooms in two years, each by hand: the dig, the bed, the door, the zone. About eight inputs, in three visits, because the bed and the door wait for the rock to be cut. It is what I did most often, and the one thing that I put off.

## What to do

1. In Zones, *Bedroom* may be drawn over rock that is not cut yet. It then marks the digging, with one wall tile left toward the nearest corridor for the door, and plans a bed at the far wall and a door in the gap.
2. Bed and door are plans like any other: they are ordered from stock, and wait in Jobs with their reason while there is none.
3. When the last tile is cut the zone stands by itself.
4. `[r]` repeats the same room beside the last one, on the same corridor.
5. The room's plan is shown before it is given, and each part can be taken out of it.
6. Nothing changes for whoever draws rooms by hand.

## Done when

Six bedrooms along a corridor take one box and five presses of a key, and stand furnished without another visit when beds and doors are in stock.
