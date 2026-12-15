# T-1223 — After rain or a thaw the meadow is dotted with blue pebbles

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 8) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1198 (option D) draws a puddle as a small uneven pool in the brook's blue, with a dark lip and a glint, on one wet grass tile in 8 and one mud tile in 3. After the snow melted (day 3–9) the surface carried hundreds of them: at zoom 2 each is a hard-edged blue oval that reads as a pebble, a gem or a dropped item more than water (`out/playtest-12-shots/k-puddles-farm.png`, on the farm plot and round the stockpile), and at zoom 1 the whole meadow is sprinkled with blue dots (`g28-snow-z1-c.png`, `g41-running-4x.png`, `c01-surface-z1-4x-night-to-day-frames/005.png`), for days after the thaw.

## What to do

Mock-ups of the same views, then a pick:

- **A.** Flatter puddles: no dark lip, the blue mixed toward the ground (a darker, glossier patch of the tile), the glint kept.
- **B.** Fewer and dried sooner after a thaw.
- **C.** Keep it.

## Spec

23 § Graphical mode (puddles, after T-1198).

## Tests

Goldens of a wet meadow if a change is picked.
