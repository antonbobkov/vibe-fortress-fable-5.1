# T-1161 — The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×

**Source:** T-1154's measurement (the reference fortress at 4×, `test/perf/reference_ticks.test.ts` with `REFERENCE_TICKS=3000` on GitHub's runners, measure run 49049162457) · **Size:** M · **Needs:** — · **Status:** open

## Why

After T-1154 the goods without a home go back to hauling a thousand an items tick, and the four ticks of 80 to 86 ms they cost on a runner between ticks 2,500 and 3,000 after the load are gone. The worst ticks left over 3,000 ticks are the new day's (tick 800 after the load: 50 ms; 69 ms before) and the hours' (22 to 36 ms, ticks at multiples of 50), against the 20 ms worst tick of performance-budget.md. T-1153 named what the new day does on this fortress: 18 threats' renown reads 13's `portableWealth` over all 25,000 items (about 23 ms locally), the connectivity pass relabels (about 33 ms locally), and a caravan may arrive. The hours carry 13's slow sweep (`sweepForeign`) and the hauls' turns.

## What to do

Time the new day's tick by system on the reference fortress (on GitHub), and cut the largest part without changing what it decides: for instance keep the portable wealth by item as the stock counts and `wealthCached` are kept, or spread the connectivity relabel. Then the hours' tick the same way. World hashes stay unchanged unless a rule is changed, which then needs the paired sweep.

## Tests

`reference_ticks.test.ts` with `REFERENCE_TICKS=3000`: the new day's tick within 20 ms on a runner; a unit test for each cut that decides as before.
