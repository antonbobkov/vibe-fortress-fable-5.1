# T-1862 — The tick of every hour in a hall of Year 12 still takes 28 ms

**Source:** [faults in the look](../../reports/audits/2026-12-29-faults-look.md) · **Kind:** performance · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

One tick in 50 does what is done by the hour. In play-test 63's hall of Year 12 (save `s32-sp2-y12`) that one took 67.6 ms in the middle case, and 28.1 ms since a kept-out cavern is no longer flooded anew each hour; the ticks between take about 8.6 ms. The budget for the worst tick is 20 ms (performance-budget § targets). At full speed a frame waits for it once every two seconds.

- What is left is spread: the dwarves' system has about 7 ms of it, and the search for the ways up (`WaysUp`) a part.
- Measure it by part with `test/perf/t1348_siege_ticks.test.ts` (`SIEGE_SAVE`), and spread over the hour what need not be done on its first tick.
- **Check:** the hour's tick of that save under 20 ms in the middle case; world hashes unchanged, or the change of rule said.
