# T-974 — A timing of the compositor against the rendering budget

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-932's work file](T-932-scene-layers.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

[performance-budget.md](../../01-architecture/performance-budget.md) § Rendering budget gives a full redraw of up to 160 × 60 cells 4 ms, and no test measures the compositor. T-932 timed `Compositor.compose` by hand while moving the tile decisions into `render/scene/`: a 160 × 60 compose of the `m2-buildings-items` fortress after 200 ticks took 5.6 ms on its branch and 6.6 ms on its base, under vitest on a machine shared with other agents. Both are over the budget's 4 ms (which also covers the canvas draw), and the graphical mode will add a second consumer of the scene. The number should be measured where it can be trusted, and kept.

## What to do

- Add a timing file to the perf tier (`vitest.perf.config.ts`): compose a 160 × 60 view of a fixed fortress (the default embark after a few hundred ticks, a view with grass, trees, buildings, items and dwarves) a few hundred times after a warm-up, and report the median ms per compose, at frame 0 and with the default overlays.
- Run it on GitHub through `measure.yml`'s timing suite, and write the figure into a dated report under `reports/audits/`.
- If the median is over the budget, open a task for the hot spots (the profile, not a guess). If the budget itself is the wrong number for a compose alone, say so in the report and propose the spec edit.

## Files

Owns: a new file under `test/perf/`, its report.

## Gates

lint, typecheck, docs:check; the perf file on GitHub.
