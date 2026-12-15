# T-1220 — The hill-top ghost is broken by dark hatched bands and reads as roads

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 5) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1194 (option B) ghosts a hill's top over the cut where the view's level runs under it. On the first screen of a new fortress (Coldford, hills) this holds up as a green see-through area with faint trees, but:

- Inside the ghost, rows of near-black hatched slate diamonds run in saw-tooth bands and single steps along the ghost's edge (`out/playtest-12-shots/k-hill-ghost-checker.png`, from `g02-pan-hill.png`; `e12-arrival-z1.png`). They are the rock cut where the ghost has nothing over it (not probed which tiles; they follow the ground's steps, not any feature the player can use).
- At zoom 1 the long ghost ridges with their dark zig-zag spine and the candy-striped rims (soil layers per tile, tan and brown) read as roads or glass walkways across the map (`e12-arrival-z1.png`, `c01-surface-z1-4x-night-to-day-frames/040.png`, crop `k-arrival-band.png`).

## What to do

Mock-ups of the arrival view at zoom 1 and 2 (the `pt12-a` save `out/playtest-12-shots/pt12a-d5.deepholm`), then a pick:

- **A.** The rock cut under a ghost takes the ghost's tint (no near-black hatch), so the ghost is one even area; a hidden cave keeps its rock mark.
- **B.** As A, and the rim's soil stripes drawn as one band in the hill's soil colour.
- **C.** Keep it.

## Spec

23 § Graphical mode (the cut and the hill-top ghost, after T-1194).

## Tests

Goldens of the arrival view if a change is picked; the frame budget at zoom 1 as T-1194 measured it.
