# T-1281 — Bramble shrubs read as green spiders

**Closed:** 2026-12-16, in 87cfb4533.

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

## Mock-ups

Rendered by the real game at 1920 × 1080 in graphics mode, zoom 1 to 3, from play-test 16's Silverstair save played on with master; the art's source patched as Vite loads it per option (mock-up code on branch `t-look-things-mockups`, not for master). Page: `reports/designs/2026-12-16-look-fixes-2.html`; PNGs: `out/t-look-things-shots/mockups/`. Scenes: the meadow by the gate, spring at 1 pm, zoom 1 to 3, and the first day of winter at noon, zoom 2 and 3.

- **Now:** canes splay from the middle down to the ground on both sides: legs; bare in winter, a dark spider.
- **A · canes over the mound:** five canes of uneven reach rooted in the mound, each arching across its top and back down onto it (they cross: a tangle), none reaching the ground beside it; berries spread over the mound. Pro: no legs at any zoom. Con: in winter the bare canes alone are still a dark tangle on the grass.
- **B · A, pale tips, clusters, a winter mound:** as A, with pale cane tips, berries in clusters along the canes, and in winter a low mound of dull leaves under the canes. Pro: reads as a thorny bush in both seasons. Con: none found; same cost.

## Decision

**B** (orchestrator's pick, prepared here). Readability first: A and B both lose the legs in summer, but in winter only B's dull mound under the canes keeps it a plant and not a dark tangle; it fits the other shrubs (a mound with something on it) and costs the same as A. Spec: 23 § Plants (the bramble's picture).

## Progress

- 2026-12-16: mock-ups done; B implemented in `src/render/sprites/art/plants.ts` (`bramble`, `BRAMBLE_RX`); test `test/unit/render/sprites/art/t1281-look-things.test.ts` (no cane reaches the ground beyond the mound, every season).
- 2026-12-16: goldens re-recorded after looking at each picture beside master's (see the commit); CI run 49973709525 green (unit 7281 passed, e2e 64 passed). Done on branch t-look-things.
