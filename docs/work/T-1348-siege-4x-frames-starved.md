# T-1348 — At 4× in a late siege, the frame rate falls to 10 and held arrows move the view 2.7 s late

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
