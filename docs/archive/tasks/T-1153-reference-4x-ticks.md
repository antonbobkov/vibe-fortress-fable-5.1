# T-1153 — The reference fortress's ticks at 4×: the average over budget and a spike every 50 ticks

**Closed:** 2026-12-12, in b7f115ac.

**Source:** T-1090's measurement ([report](../../../reports/audits/2026-12-12-graphics-frame-at-4x-pass-2.md)); [play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) item 8 · **Size:** M · **Needs:** — · **Status:** open

## Why

Play-test 6 found the game at 4× on the reference fortress at 26 fps, its worst frame 383 ms, with long tasks 4.6 s of 8 s. The graphical map's frame there is 5–8 ms in Chromium on GitHub's runners (T-1090). The rest is the simulation:

- **The average tick is about 9.3 ms** in Node on the reference fortress (ticks 100–800 after the load), against the 6 ms target of performance-budget.md. At 4× the game asks for 80 ticks a second: about 740 ms of every second, which leaves room for about 26 frames of 10 ms. That is the play-test's 26 fps.
- **Every 50th tick takes 40–220 ms**, almost all of it in 13 items (`hauling.ts`'s tick). In one profile of six such ticks (Node, 0.1 ms sampling): hauling's tick 34 ms a spike, of it `bestFor` / `slotFor` 15 ms (a stockpile slot for each good) and `clearAside` / `asideTile` 14 ms (the spatial index's `at` under them), and `stockpiles.ts`'s `scanContainers` / `scanTiles` 8–13 ms. At 4× such a tick comes every 0.6 s; a frame that runs one with its other ticks, or a collection, is the play-test's hitch.

## What to do

- Find what runs in the items system on every fifth of its ticks (its cadence is 10), and spread it over the ticks between, or make its searches incremental (keep the free slots and the items set aside per stockpile, updated on the events that change them).
- Bring the reference fortress's average tick toward 6 ms: profile the ticks between the spikes the same way (`per-system.test.ts`'s method on the reference fixture).

## Tests

A timing line for the reference fortress's 50th ticks in `perf_reference.test.ts` (or measure.yml's `timing` suite), and the world hash unchanged unless the fix is a rule change.
