# T-978 — The sprite atlas's build time against its budget, with every art batch in

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-946](T-946-art-workshops.md) · **Size:** S · **Needs:** the art batches · **Status:** open

## Why

The atlas is drawn once at startup in at most 1.5 s ([performance-budget.md](../../01-architecture/performance-budget.md) § Rendering budget, unmeasured). The workshops alone are 926 frames and about 0.4 s of it warm in Node (0.55 to 1 s cold), and T-921's inventory counts about 4,600 frames in all.

## What to do

- When the art batches have landed, measure `SpriteAtlas.build` in the browser (cold, the release build) and in Node, by batch.
- If it is over: draw a frame on first use instead of all at startup (the workshops' working loops and back facings first), or draw a workshop's still pieces once into a whole picture and cut it, or move the build to a worker. Record the numbers in performance-budget.md.

## Tests

A perf test of the build under `test/perf/`, with the budget as its bound.
