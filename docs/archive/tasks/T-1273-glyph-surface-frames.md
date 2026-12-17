# T-1273 — Glyph mode at a snowy surface runs at 33 ms a frame, even paused

**Closed:** 2026-12-16, in 4208a036f.

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 7) · **Size:** S · **Needs:** — · **Status:** open

## Why

Boarkeep, 13 dwarves, a snow-covered tundra. Headless Chromium at 1920 × 1080, the same machine and method as play-test 17. Glyph mode (F6) at the surface level z28 runs at half the frame rate of graphics mode at the same spot, even paused (`reports/audits/2026-12-16-playtest-18/glyph-surface.webp`):

| View | Paused median / p95 / max | 4× median / p95 / max | `drawImage` calls a frame |
|---|---|---|---|
| Graphics, z28 surface | 16.7 / 16.8 / 16.8 | 16.7 / 33.4 / 50.1 | 889 |
| Glyphs, z28 surface | 33.3 / 33.4 / 49.9 | 33.3 / 33.4 / 66.6 | 6,192 |
| Glyphs, z24 hall (underground) | 16.7 / 16.7 / 16.8 | — | 757 |

I measured it twice: on Winter 8 during a cold snap, and on Spring 4, Year 2 under an overcast sky with no snow falling. A 4 s CPU profile of the glyph surface, paused, puts 49% of the time in `drawImage` and 34% in "(program)" (the GPU and canvas work). The game's own code takes little: `sheet` (`render/atlas.ts`) 2.9%, `composeMapCell` 1.9%.

So the glyph renderer redraws about every cell of the screen every frame at the surface: 6,192 draws is roughly the whole grid. Underground it redraws only a few hundred. Something on the surface keeps all cells dirty: the snow cover, the outdoor lighting, or the weather particles' cells. Play-test 17 measured glyphs only underground (z19 and z4, 16.7 ms).

## What to do

- Find what marks every outdoor cell dirty each frame in glyph mode (weather particles, snow sparkle, the lighting step) and redraw only cells whose glyph or colour changed. Then the surface costs what underground does when nothing moves.

## Spec

- None expected; `23` § Performance already asks that a still frame cost nothing.

## Tests

- A render test: two consecutive glyph frames of a snowy surface with nothing moving draw fewer than a set number of cells (a draw-count probe, as the iso renderer's tests use).
