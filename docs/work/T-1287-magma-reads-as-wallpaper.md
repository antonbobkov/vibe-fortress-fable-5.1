# T-1287 — A magma sea reads as a repeating wallpaper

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
