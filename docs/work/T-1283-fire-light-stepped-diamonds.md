# T-1283 — Fire light falls in hard tile-stepped diamonds, so the hearth's light reads as a rug

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 5) · **Size:** M · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1183 (option B, an orchestrator pick) lays a warm pool of light round each fire. Spec 23 § Fire light keeps the light per tile (`strength × smoothstep(1 − d / reach)`, in `ISO_FIRE_LIGHT_PARTS` steps), and each floor diamond is drawn at one shade. In Silverstair's hearth hall (z26, zoom 3, day and night) the pool is a stepped stack of flat diamonds with hard edges: a bright tan centre, a ring of a darker tan, then the unlit grey, each edge a sharp tile line (`reports/audits/2026-12-16-playtest-21/hearth-light-diamonds.webp`). It reads as a patterned rug laid round the hearth, not as light falling off. The workshops' pools at z25 read the same, smaller.

The light itself is a good idea: it makes the hearth the warm centre of the hall, and the flicker on the fire is lovely. Only the falloff is too blocky.

## What to do

Mock-ups of the hearth hall and the workshop floor at zoom 2 and 3, then a pick:

- **A.** Smooth the falloff inside the tile: shade each floor diamond by its corners' light (four values, blended across the diamond) instead of one value.
- **B.** Dither the edge between two light steps (an ordered dither over two or three pixels), keeping one value a tile.
- **C.** Keep it.

## Spec

23 § Isometric view › Fire light (how a tile's light is drawn over its floor).

## Tests

Goldens of a lit hall, if a change is picked; the fire-light unit test (`t1183-fire-light.test.ts`) still holds.
