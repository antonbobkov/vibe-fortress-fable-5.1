# T-1344 — The three-year script's barrels and logs after a keep order counts empty containers

**Closed:** 2026-12-17, in a838dfb38.

**Source:** the paired sweep of the play-test 23 fixes (empty barrels counted, food kept from brewing) · **Size:** S · **Needs:** — · **Status:** open

## Why

- A container's keep-in-stock order now counts only the empty ones (12 § Work orders). The three-year script's carpenter kept "20 barrels", a count of every barrel that was soon met; as 20 empties it was seldom met, so the sweep's second year made twice the barrels (3336 to 6892 across the sweep) and its days without logs rose from 1337 to 3222.
- Lowering the script's order to 8 empties changed little: year-two barrels 6883, days without logs 2985. The still, the food piles (Barrels wanted) and the brews keep every barrel full, so the empties stay under 8 and the carpenter keeps making them.
- The same sweep's dwarves drank water about 2.4 times as often as before (921 to 2257): the food kept for eating holds the still's maintain brews at the floor. The waiver for a hall short of drink halved it (from 3964).
- Deaths passed (+0.97 noises), so this is the script's economy, not a death cost.

## What to do

- Find what fills the script's barrels (food pile Barrels wanted, still output, the seed bag/barrel use) and set its carpenter's empty-barrel order to what the still really needs, or keep barrels by a `once` order per season; measure barrels and noLogDays against the master sweep.
- Look at whether the script's brew order (and the food kept) should leave fewer dwarves drinking water; the water is not harmful, but it is a thought ("drank water") the play-test fortress may not want.

## Spec

- None expected (the script is a test tool); `docs/04-implementation/testing-strategy.md` if the sweep's economy lines change.

## Tests

- The paired sweep: barrels by year and noLogDays back near the master figures, deaths not up.
