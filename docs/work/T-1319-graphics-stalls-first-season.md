# T-1319 — Graphics mode stalls for 0.2–4 s at a time in the first season, gone by Year 3

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 10) · **Size:** M · **Needs:** a trace on Actions · **Status:** open

## Why

Headless Chromium (ANGLE, GTX 1050 Ti), 1920 × 1080, test build from `vite preview`, Hearthrest in Spring and Summer of Year 1 (7–10 dwarves digging the hall, chopping, a grass fire):

| When | Median / p95 / max ms | Ticks a second |
|---|---|---|
| Zoom 1, running 1× | 16.7 / 183 / 1,783 | under 20 |
| Zoom 1, 4× | frames of 1.7–4 s | 8.6–18.7 (of 80) |
| Zoom 2–3, 4× | p95 400–800 in some windows | — |
| Glyph mode (F6), same moment | 16.7 / 16.7 / 16.8 | 82 |
| Paused, any zoom | 16.7 flat | — |

A CPU profile was mostly idle with render about 1 s in 6.5 s (drawImage, paintMap, colours, underlay); the debug panel's sim tick was 0.3 ms. Later in Year 1 the 4× windows were mostly flat (one 40 s window max 216 ms). At Year 3 and Year 4, with 11–13 dwarves, 24 pets in the hall and digging under way, every window was flat (see the report's table). So it hits the first hour, when a new player judges the game.

Likely candidates: map changes (dig, chop, fire) re-painting large parts of the terrain cache, or first-use atlas builds of new sprites (T-1309 shows the cold atlas build is already near its budget). T-1283 (smooth fire light) landed just before this build.

## What to do

- Reproduce on Actions with the record or measure tools: a fresh embark, designate a 20 × 7 hall and a chop box, 4×, zoom 1, two minutes of frame times and a performance trace.
- Find what the long frames do; fix or spread the work over frames.

## Spec

- `docs/01-architecture/performance-budget.md` § Rendering budget (no frame over the budget while running).

## Tests

- A Measure-suite case: early-game digging at 4×, zoom 1: p95 under 33 ms.
