# T-1862 — The tick of every hour in a hall of Year 12 still takes 28 ms

**Closed:** 2026-12-29.

**Source:** [faults in the look](../../../reports/audits/2026-12-29-faults-look.md) · **Kind:** performance · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

One tick in 50 does what is done by the hour. In play-test 63's hall of Year 12 (save `s32-sp2-y12`) that one took 67.6 ms in the middle case, and 28.1 ms since a kept-out cavern is no longer flooded anew each hour; the ticks between take about 8.6 ms. The budget for the worst tick is 20 ms (performance-budget § targets). At full speed a frame waits for it once every two seconds.

- What is left is spread: the dwarves' system has about 7 ms of it, and the search for the ways up (`WaysUp`) a part.
- Measure it by part with `test/perf/t1348_siege_ticks.test.ts` (`SIEGE_SAVE`), and spread over the hour what need not be done on its first tick.
- **Check:** the hour's tick of that save under 20 ms in the middle case; world hashes unchanged, or the change of rule said.

## What was done

- The hour's tick of `s32-sp2-y12` was measured over a whole year on GitHub, old code against new in one run: the middle case 10.6 → 8.4 ms, the worst hundredth 25.9 → 19.3. On the desktop the first hours of that save went from about 27 to about 18.5 ms. The very first hour's tick after the save is opened is dearer: 71 → 59 ms on GitHub, once.
- The ways up (`WaysUp`) are looked for only as far as a question needs, and shared between the kept-out caverns; the far shore is found over marks and not sets.
- The other hitches of old halls were mended with it: the report [Old halls: where the game hitches](../../../reports/audits/2026-12-29-old-hall-speed.md) lists them, and what is left.
- **Tests:** `test/unit/t1862-old-halls.test.ts` and `test/unit/t1862-save-in-steps.test.ts` count the work, and fail without the mends. The world's hash is the same after a whole year in four halls.
