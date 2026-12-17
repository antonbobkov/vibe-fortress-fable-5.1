# T-1287 — A magma sea reads as a repeating wallpaper

**Closed:** 2026-12-17, in 2ecca1efe.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 9) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

Magma is drawn with one picture a tile: an orange ground with dark crust blobs rimmed in yellow and a few sparks. Over a large area every tile repeats the same blobs in the same place, so the magma sea is a regular wallpaper: rows of identical dark shapes marching across the screen (`reports/audits/2026-12-16-playtest-21/magma-wallpaper.webp`, the Inside the rock playground at z3, zoom 3; play-test 17's `out/t-playtest-17-shots/38-z3-magma.png` shows the same in Silverstair's magma room). Four frames 400 ms apart in a build with motion were identical, so nothing moves to break the pattern. It is the brightest and most saturated thing in the game, so the repetition is the first thing seen.

Silverstair at Year 4 has not reached its magma sea; this hurts the late game, when a fortress opens it for its magma forges.

## What to do

Mock-ups of a magma sea at zoom 1, 2 and 3, then a pick:

- **A.** Vary the crust by tile hash (three or four pictures, turned and mirrored), as the meadow varies its grass, so no pattern repeats in rows.
- **B.** A, and a slow drift: the crust's pictures change on the slow animation clock (off under Reduced motion).
- **C.** Keep it.

## Spec

23 § Isometric view (fluids, the magma's picture), and § Animation if B is picked.

## Tests

Goldens of a magma sea, if a change is picked.

## Mock-ups

Real 1920 × 1080 renders of the Inside the rock playground's magma (z3) at zoom 1, 2 and 3, on the `t-look-3-mockups` branch (not for master); the page is [`reports/designs/2026-12-16-look-fixes-3.html`](../../../reports/designs/2026-12-16-look-fixes-3.html).

- **A, an 8-tile square** (64 frames): the same field over a square twice as large. It still repeats, at a longer period; the rows are visible at zoom 1.
- **B (the work file's A), corner plates over fine melt** (81 + 16 frames): crust plates set by a hash of each corner, over a finer melt. It has no repeat but looks spotty, the crust scattered flecks with a diagonal bias, and less like magma.
- **C, the field swelled at its corners** (256 frames): today's field and thresholds, each grid corner raising or sinking the crust by ±0.4 (a hashed bit blended across the tile), so each copy of a piece takes one of 16 swellings. It keeps today's look and breaks the rows, and tiles sharing a corner swell alike, so the crust runs on with no seam.
- The work file's B (a slow drift) was not drawn: it needs the moving pass, or rebuilding the chunks on a clock, which costs frames on a large sea.

## Decision

**C** (orchestrator's agent's pick, 2026-12-16). It is the only option that keeps the magma's look and has no repeat to read. It is still (Reduced motion needs nothing). It costs 256 atlas frames drawn once, and nothing per frame. Each corner's bit hashes the world corner and level, so the swelling stays in place as the view turns. New constants: `ISO_MAGMA_SWELL` 0.4 and `ISO_MAGMA_BUBBLE_SHARE` 0.3 (a bubble on that share of frames, where there was one on every piece).

## Progress

- 2026-12-16: mock-ups A, B and C; picked C; implemented (`art/fluids.ts` `magmaVariant`, `layers/fluids.ts` `magmaTopVariant`); spec 23 § Fluids and its constants; test `test/unit/render/iso/t1287-magma-sea.test.ts`.
- 2026-12-17: frame times, Measure (graphics) on GitHub, master 5c62b1533 (run 50003526447) against this branch (run 50003565246), median ms: Node still 5.22 / 5.53, Node 4× 7.97 / 7.14, Node 4× zoom 1 9.73 / 9.29; Chromium still 3.67 / 3.35, 4× 5.32 / 4.89, 4× zoom 1 3.66 / 4.06, longest after a turn 5.57 / 5.98. All within 16.7 ms and within the runs' noise. Both runs failed only the release build's cold atlas build (1,609 / 1,581 ms against 1,500), as master does (docs/work/T-1309-atlas-cold-build-over-budget.md).
