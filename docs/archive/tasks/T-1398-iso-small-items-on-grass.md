# T-1398 — Small, dark or green loose items are specks on grass at the default zoom

**Closed:** 2026-12-24.

**Source:** graphics parity audit 2 (`reports/audits/2026-12-22-graphics-parity-2.md`, finding 2) · **Severity:** polish · **Size:** S · **Needs:** mock-ups for the owner (a look change) · **Status:** done on the branch

## Why

All 171 item rows have art of their own, and on worked stone in a hall they all read at zoom 2 (`30-items-hall-*.png`). On outdoor grass at zoom 2 (`Auto` at 1920 × 1080), many are a few pixels with no edge against the ground (`30-items-grass-*.png`):

- **Green items blend in:** brightleaf, calm and mending draughts, spider venom: green on green.
- **Small dark items are specks:** ore, powder, plant food, peat brick, murky draught, raw meat, guano, mug. They show at zoom 4, but on grass at zoom 2 you have to know where they lie.

Glyph mode draws each as a full cell glyph on black, so a lost item on the meadow (a dropped draught, a raid's loot, a hauler's spill) is found at a glance. Arrows and bolts are thin on purpose (T-1073) and are not part of this.

## What to do

A look change: make mock-ups for the owner first. Options to draw, on the played fortress's meadow at zoom 2 and 4:

- **A. A dark one-pixel outline** around every loose item's sprite on outdoor ground (the arrows' faint outline of 23, made full strength for items).
- **B. A small shadow or ground patch** under a loose item on grass (as creatures got in T-1182).
- **C. Leave as is**, since zoom 4 reads and inspection finds them.

## Tests

Unit: at zoom 2 on grass, a mending draught's sprite differs from the grass around it along its edge by at least a set contrast. Graphics goldens with items on grass re-recorded and named.

## Spec

- `docs/02-systems/23-rendering.md` § Graphical mode › Items.

## Decision

**Owner, 2026-12-24:** B, the shadow: a small shadow under a loose item on grass. The patch is `reports/designs/2026-12-22-grass-readability/t1398-B.diff`.

## What was done

`layers/items.ts` draws the mock-up's shadow under each loose item outdoors. It departs from the patch in where the shadow does not go, each a case the mock-up's scene did not hold: it lies with the floors, under every standing picture, so it never darkens a creature standing behind the item; a body drawn in layers has one, not one a layer; and there is none on a tile with a building, a plant or a fluid.

## Done when

`t940-items` (the shadow, and where there is none); the graphics goldens with items outdoors re-recorded.
