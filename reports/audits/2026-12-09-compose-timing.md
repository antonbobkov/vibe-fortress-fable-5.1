# Measurement: the glyph compositor against the rendering budget

**Task:** T-974 · **Date:** 2026-12-09 · **Commit measured:** `d87bbad8` (t970-graphics-tech) · **Kind:** a timing of `Compositor.compose` against [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, in Node on GitHub's runners · **Source:** [the T-974 work file](../../docs/work/T-974-compose-timing.md)

## The answer

- **A 160 × 60 compose takes 8.17 ms** (median of 400; quartiles 8.12–8.36 ms, range 8.04–11.12 ms) on the played fortress, against the budget's 4 ms for a full redraw, which also covers the canvas draw. It is over by about twice.
- **The budget is the right number.** A third of the compose is the surface variety's noise, which is the same every frame for ground that has not changed; the cell rules themselves take about half the time. Nothing in the profile says 4 ms is out of reach, so no spec edit is proposed. The hot spots are `T-NEW-compose-hot-spots.md`.

## How it was measured

`test/perf/compose_timing.test.ts` (new, in the performance tier), run by `gh workflow run measure.yml -f suite=timing` (run 48275430678), which now runs it beside `per-system.test.ts` and `perf_reference.test.ts`.

- **Fixture:** `test/fixtures/played-fortress.deepholm`: the default embark played 4,200 ticks by a script, 20 dwarves, its workshops, stockpiles, farm and items on the surface among grass and trees. Its map is 96 × 96, so the 160-column view shows the whole map width; the 60 rows hold the map rows, the log and the status rows.
- **View:** the wagon's level (z 27), the view's top left at (0, 36) so the wagon is at its centre; frame 0 (`animFrame: 0`), the default overlays, the sidebar closed, no cursor.
- **Method:** one `Compositor`, 50 composes to warm it, then 400 timed, each by `performance.now()` around `compose(readers, view, 160, 60)`. The median, the quartiles and the range are printed.
- **Profile:** with `COMPOSE_PROFILE` set (the timing suite sets `out/compose.cpuprofile`), 400 more composes run under `node:inspector`'s sampling profiler (100 µs), after the timed ones so the sampling does not slow them. The profile is in the run's artifact; the test prints the functions with the most self time.

The figure gates nothing: the budget covers the canvas draw too, and how far it moves on one runner is not yet known. On a local Windows machine shared with other agents the same test gave 10.8 ms.

## The profile

Self time of 400 composes, by function (the top twenty, 3.7 s in all):

| Self time | Share | Function |
|---|---|---|
| 353 ms | 9.6% | `mix`, `render/surface.ts` |
| 304 ms | 8.3% | `composeMapCell`, `render/compositor.ts` |
| 291 ms | 7.9% | `lattice`, `core/noise.ts` |
| 230 ms | 6.3% | `floorCell`, `render/compositor.ts` |
| 181 ms | 4.9% | `terrainCell`, `render/compositor.ts` |
| 179 ms | 4.9% | `tunnelOver`, `render/compositor.ts` |
| 166 ms | 4.5% | `valueNoise2`, `core/noise.ts` |
| 119 ms | 3.2% | `compose`, `render/compositor.ts` |
| 118 ms | 3.2% | `variant`, `render/scene/scene.ts` |
| 113 ms | 3.1% | `locate`, `core/noise.ts` |
| 112 ms | 3.1% | `smoothstep`, `core/noise.ts` |
| 99 ms | 2.7% | the profiler's own `post` |
| 95 ms | 2.6% | `patch`, `render/surface.ts` |
| 91 ms | 2.5% | `overlays`, `render/scene/scene.ts` |
| 70 ms | 1.9% | `terrainInto`, `render/scene/scene.ts` |
| 70 ms | 1.9% | `itemsIn`, `render/scene/scene.ts` |
| 67 ms | 1.8% | `foldInt`, `core/noise.ts` |
| 66 ms | 1.8% | `grass`, `render/surface.ts` |
| 64 ms | 1.7% | `fluid`, `render/scene/scene.ts` |
| 62 ms | 1.7% | `ranked`, `render/scene/scene.ts` |

Grouped:

- **The surface variety** (23 § Compositor step 2, `render/surface.ts` over `core/noise.ts`): `mix`, `patch`, `grass`, `lattice`, `valueNoise2`, `locate`, `smoothstep`, `foldInt`: about 35% of the self time. It hashes value noise for every outdoor floor cell of every frame, though the ground's look changes only when its tile changes.
- **The cell rules** (`composeMapCell`, `floorCell`, `terrainCell`, `tunnelOver`, `compose`): about 28%.
- **The scene's questions** (`variant`, `overlays`, `terrainInto`, `itemsIn`, `fluid`, `ranked`): about 13%.

## What follows

`T-NEW-compose-hot-spots.md`: keep the surface variety's colours per tile (built when a tile's look changes, as the render-dirty marks say), and look again at `tunnelOver` and `variant`, which are asked for every cell. Measure with this test before and after.
