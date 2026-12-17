# T-1281 — Bramble shrubs read as green spiders

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 3) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

The bramble (`src/render/sprites/art/plants.ts`, about line 927) is a low mound with seven canes that arch out and down to the ground on both sides, in turn. At zoom 2 and 3 the arching canes are legs: each bramble reads as a crab or a big green spider squatting in the grass, with the berries as its eyes (`reports/audits/2026-12-16-playtest-21/bramble-spiders.webp`, Silverstair's surface in spring). In winter the bare canes are dark and the likeness is stronger: a black spider on the snowless grass (`bramble-winter.webp`, the Meadow playground on Day 1 of Winter).

Brambles are common on the meadow (dozens on Silverstair's surface screen), so the surface looks infested, and a real spider or crawler (the game has cave crawlers) would be hard to tell from one at a glance.

## What to do

Mock-ups of the bramble in each season at zoom 2 and 3 on Silverstair's surface, then a pick:

- **A.** Canes that rise and arch over and inside the mound, fewer (four or five), of uneven length, none touching the ground beside it, so the outline is a tangle and not a body with legs.
- **B.** A, with lighter thorn tips and the berries spread through the tangle, not in a row on top.
- **C.** Keep it.

## Spec

23 § Plants (the bramble's picture), if its description changes.

## Tests

Goldens with brambles, if a change is picked.
