# T-1683 — A won camp is left full, with our dead in it

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 4 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Nine stormed Wind's Rib and won: 0 of 14 goblins left. They came home with two linen ropes, 32 ☼ of the 510 the screen had named. The book said "We left Gorm Golddelve and Halla Wolfstone at Wind's Rib", and 20 other things lay there too, an iron mail shirt among them.

Two weeks later two recruits walked to the empty camp and fetched it all. The book then had Gorm and Halla "answered for", at a place where nobody was.

## Why

By the code: taking stops at tick `TAKE_UNTIL` (1700) of the fight. Our own dead are third on the list, after the wounded and the captives. It was a long fight, and carrying Einar out came first. I did not time it, so check that this is the cause.

At Reed Sink, a shorter fight, they did carry Melkorka home.

## How to reproduce

`t-Whenhalf` in `out/t-playtest-46-saves/` has the tale (`[r]`, `[t]`). `h-sp5` with 24 hours' wait and the order "When half are down" plays it again.

## What to do

The party has a whole day there ("5 days out, 1 day there"). Once no holder stands and nobody bleeds, work out the rest without the clock: our dead, our own gear, then goods, up to what they can carry. Keep the clock for a party that is turning back.

Where they cannot carry everything, the tale says what they left and why.

## Done when

- A won storm leaves none of our dead behind while somebody has hands free.
- Over 48 tries of `h-sp5`, what comes home from the won ones is near what the screen says.
