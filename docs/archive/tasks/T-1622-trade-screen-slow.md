# T-1622 — The trade screen takes two seconds a key with a thousand loose arrows at the depot

**Closed:** 2026-12-25, in 5fcea9ce6.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

About 1,300 loose arrows had been carried to the trade depot. Each key in the trade screen then took about two seconds. Seen once; the cause was not looked for.

## What to do

Measure it with a depot of 1,300 loose arrows of a few kinds and qualities, find what is worked out again on every key or frame, and work it out once. Rows of the same good, material and quality are one row with a count, if they are not yet. Look at Stocks and the Move goods list with the same pile.

## Done when

A key in the trade screen, Stocks and Move goods answers within a frame or two (under 50 ms) with 1,300 loose arrows, and a test or a perf probe keeps it.

## What it was

Not the arrows. Each row the screen drew asked for its quantity, and each such question (two a row in graphics mode, one in glyph mode) valued every good of the column again. A Hillfolk caravan brings some 700 goods, so one key valued them 69 times, 48,300 prices. Three quarters of the time went into reading the preference table afresh for each price.

Play-test 41's hall was measured in the running game (Chrome, 1920x1080), from the save of Summer 11, Year 5, with every arrow in reach ordered to the depot for the measurement: 2,163 arrows in 103 stacks when the trade opened, against 700 merchant goods. The same with 1,300 of them split into single arrows (1,403 stacks). Longest key of a run, in ms:

| Screen | Arrows | Before, graphics | After, graphics | Before, glyphs | After, glyphs |
|---|---|---|---|---|---|
| Trade | 103 stacks | 1,415 | 20 | 686 | 6 |
| Trade | 1,403 stacks | 1,964 | 27 | 882 | 23 |
| Depot | 1,403 stacks | 51 | 27 | 46 | 14 |
| Stocks | 1,403 stacks | 24 | 23 | 10 | 10 |
| Move goods | 1,403 stacks | 34 | 38 | 15 | 15 |

The save with no arrow ordered (Summer 15) took 600 ms a key in glyph mode, so any big caravan was slow.

## Decision

- A draw works out each column once; the keys, the pointer, the totals and the merchant's line use the columns as drawn. An offer drops them.
- `preferencePercent` keeps the percents it has read, per registry. The depot panel, which values its goods in every frame, gains by it too.
- Stocks and Move goods are left as they are: they read the pile a set number of times and stay under 50 ms.
- The rows were merged by good, material and quality already.
- Why the arrows were there: only an order (`MoveToDepot`, Stocks' depot pick) takes goods to the depot. Between the saves of Summer 11 and Summer 15 the player sold the Hillfolk 1,197 arrows, in 53 stacks. The haulers carry a stack at a time, not an arrow: ordering all 2,171 in the same hall made 111 hauls. No fault, no task. A player who wants fewer there picks one row of arrows, not `ammo`, or takes a row back with `[r]`.
