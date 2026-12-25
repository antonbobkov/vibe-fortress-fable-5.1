# T-1582 — Merchants stand by while raiders break the depot under their feet

**Closed:** 2026-12-24.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 7 · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Twice in Wolfgate a raid found a caravan at the depot. Sixteen goblins, and eighteen the next time, stood in a ring round it among the merchants and their mules, and beat on the depot for about ten hours. Neither side struck the other, and the merchants stayed where they were. When an ambush was sprung beside another caravan, its elves did fight. They killed at least two of the seven goblins, and lost at least four of their own.

**Decided 2026-12-24 (orchestrator):** A where the caravan has guards, else B: the guards defend the depot as they do against an ambush, and a caravan without guards packs up and says so.

## What to do

One of:

- **A. The guards defend the depot** as they fight an ambush.
- **B. The caravan packs up and leaves** when raiders come near, and says so; the visit is lost, not the merchants.
- **C. Leave it** as a truce, and say so in the caravan's line.

My pick is A where the caravan has guards, else B.

## How to reproduce

Load `out/t-playtest-37-saves/B12-burn.deepholm` and watch the depot.

## Done when

Decided, and a test has the chosen behaviour.

## Decision

A and B, as decided ([20](../../02-systems/20-trade-and-caravans.md) § Movement, step 5). `test/unit/trade/t1577-depot-lost.test.ts`.

- **Only for the depot.** The guards go for the band sent to wreck the depot itself, once it is within six tiles, and not for raiders who pass or wreck something else.
- **The raiders strike back**, the band as one; until now a raider took no notice of a trader who hit it.
- **From the first blow on one of its own it is an attack** by the rules that were there: the caravan leaves, and the guards cover it for a day.
- **The people's regard.** The existing rule of blame holds (T-740): a death counts only when the fortress caused it, so what the raiders kill costs nothing. Nothing was changed there.
- In `B12-burn.deepholm` the guards struck 64 blows and the goblins 32: three goblins and two of the caravan died, the rest left, the goods with them. The depot fell afterwards.
