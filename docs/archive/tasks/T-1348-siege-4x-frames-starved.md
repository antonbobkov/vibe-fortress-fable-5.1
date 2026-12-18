# T-1348 — At 4× in a late siege, the frame rate falls to 10 and held arrows move the view 2.7 s late

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 1) · **Size:** M · **Needs:** the frame loop's tick budget, or a faster tick with 80 dwarves and 60 hostiles · **Status:** open

## Why

I played Year-6 saves of the three-year script's fortress, carried on to seven years on Actions (Measure run 50169136324, seed `three-years-p2-3`, peril 2; run 50169141121, `three-years-p4-1`, peril 4). The saves are `<seed>-siege-d561.deepholm` and `<seed>-siege-d607.deepholm` in those runs' artifacts. I played them in the release build (`vite preview --mode test`), graphics mode, 1920 × 1080, headless Chromium drawing on the machine's GPU (GTX 1050 Ti through ANGLE).

With 78–80 dwarves and a siege of 63–66 on the map, at 4×:

- The game keeps 80 ticks a second, at 11–13 ms a tick (systems 10, 16 and 18 the largest).
- The frames take 67–100 ms (10–15 a second), the worst 184 ms.
- Held arrow keys at zoom 1 and 2: median 104–108 ms a frame; key to frame median 1.5 s, worst 2.7 s. The view keeps moving for over two seconds after the key is let go.
- A drag: 100–158 ms frames. A level change's picture: up to 760 ms.
- At 1× and 2× the same siege runs at 20 and 40 ticks a second with 16.7 ms frames (p95 ~30 ms at 1×).
- Out of a siege (the Year-8 save, 74 dwarves), 4× holds 16.7 ms frames: held arrows p95 ≤ 26 ms, key to frame ≤ 67 ms.

This is `MAX_TICKS_PER_FRAME` working as written (simulation-core.md): a frame of 100 ms owes 8 ticks, 8 ticks take 100 ms, and the loop settles there. The budget's 6 ms average tick (performance-budget.md) is what keeps 4× inside a frame, and a late siege doubles it. The status bar keeps "4x" and never shows "slow", so a player sees the game freeze up in exactly the fight they want to watch.

Once, at the very start of the peril-2 siege (Spring 1, Year 6, hours 1–8), the game ran 1.7 ticks a second for 150 s with "slow" on the status bar. I could not make that happen again from the same save.

## What to do

- Give the frame loop a budget in time as well as in ticks: stop ticking once a frame's ticks have taken about `MAX_TICK_MS_PER_FRAME` (say 10 ms). The game then runs slower than 4× when it cannot keep up, with "slow" on the status bar, and the frames and the keys stay quick.
- Separately, profile the siege's tick (10 dwarves, 16 combat, 18 threats) on these saves. The perf agent's reference-fortress work may cover part of it.
- Re-measure with the play-test's pan cases (held arrows, drag, level changes at zooms 1–3) on `three-years-p4-1-siege-d607.deepholm`.

## Spec

- `docs/01-architecture/simulation-core.md` (the frame loop), `constants.md` (`MAX_TICKS_PER_FRAME`).
- `docs/01-architecture/performance-budget.md` § Rendering budget, and the 6 ms tick.
- `docs/01-architecture/tech-stack.md` (the status bar's actual ticks a second).

## Tests

- A unit test of the frame driver: with ticks of 12 ms, a frame runs no more than the time budget allows, and the host reports it is behind.
- The pan and level case of `measure.yml`'s graphics suite on a siege save, with key to frame under 200 ms.

## Progress

- The frame loop has a time budget as well as a tick cap (`MAX_TICK_MS_PER_FRAME` = 10 ms, simulation-core.md): a frame always runs one tick when one is owed, starts no further tick once its ticks have taken 10 ms, and drops what it still owes. When the ticks cannot keep up the game runs slower than asked, the rate falls under 80% of it, and load shedding's "4x slow" shows on the status bar after its 2 s; input and drawing get every frame. Headless runs and world hashes are untouched (the budget is the browser's frame loop only).
- The siege save is play-test 25's `three-years-p4-1-siege-d607.deepholm` as `test/fixtures/siege-late-p4.deepholm`. `test/perf/t1348_siege_ticks.test.ts` breaks its ticks down: 13.8 ms a tick on average over 600 ticks; 10 (dwarves) 5.8, 18 (threats) 2.0, 11 (jobs) 2.0, 08 1.6, 16 1.4 ms. The hot path is each dwarf's urgent-job check reading shelter and retreat tiles every tick. No cheap win kept: reordering the urgent check moved the hash for no gain, and a hash-neutral scan in the retreat tile was within noise.
- The pan and level spec now reports frames over 100 ms, ticks a second, key to frame from the key event's own time (a key that waited behind long frames counts its wait), and starts each case at the speed asked for (the siege's alerts auto-pause the game, which had made later cases measure a paused game).
- Local GPU, 1920 × 1080, the siege save at 4×, zooms 1 and 2 on the surface (before: base + the measure; after: this branch):

| Case | Frames | over 100 ms | p95 of p95 | worst | key to frame median / worst | ticks/s |
|---|---|---|---|---|---|---|
| pan by key, before | 921 | 35 | 119.3 ms | 135 ms | 639 / 2652 ms | 77–81 |
| pan by key, after | 2430 | 0 | 32.0 ms | 75 ms | 35 / 105 ms | 55–65 |
| drag, before | 100 | 3 | 99.5 ms | 111 ms | | 78 |
| drag, after | 282 | 0 | 29.3 ms | 46 ms | | 58 |
| one level, before | 93 | 7 | 123.8 ms | 124 ms | 237 / 318 ms | 74–81 |
| one level, after | 224 | 0 | 43.3 ms | 83 ms | 55 / 72 ms | 57–61 |
| rapid levels, before | 175 | 1 | 98.5 ms | 103 ms | 159 / 427 ms | 78–81 |
| rapid levels, after | 367 | 0 | 33.8 ms | 44 ms | 46 / 77 ms | 58–62 |
| still, before | 135 | 0 | 61.5 ms | 68 ms | | 80 |
| still, after | 289 | 0 | 26.1 ms | 36 ms | | 60–65 |

  The siege runs at about 3× instead of 4× on this machine, and every frame is under 100 ms.
- On Actions (Measure, suite graphics, the same save at 4×, zooms 1 to 3, surface and underground; before run 50208411766 on base + the measure, after run 50209458249). The runner ticks faster than this machine, so it kept nearly 4× (70–80 ticks/s after, 77–85 before):

| Case | over 100 ms before → after | p95 of p95 before → after | worst before → after | key to frame worst before → after |
|---|---|---|---|---|
| pan by key | 17 of 6934 → 1 of 7521 | 65.0 → 45.8 ms | 271 → 197 ms | 1557 → 150 ms |
| drag | 1 of 782 → 0 of 851 | 64.0 → 43.6 ms | 119 → 68 ms | |
| one level | 0 → 0 | 66.8 → 53.0 ms | 87 → 66 ms | 93 → 56 ms |
| rapid levels | 2 of 974 → 0 of 1038 | 69.2 → 56.9 ms | 110 → 96 ms | 150 → 180 ms |
| still | 4 of 795 → 0 of 860 | 63.0 → 45.9 ms | 126 → 66 ms | |
