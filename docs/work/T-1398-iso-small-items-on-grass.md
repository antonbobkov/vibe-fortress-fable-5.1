# T-1398 — Small, dark or green loose items are specks on grass at the default zoom

**Source:** graphics parity audit 2 (`reports/audits/2026-12-22-graphics-parity-2.md`, finding 2) · **Severity:** polish · **Size:** S · **Needs:** mock-ups for the owner (a look change) · **Status:** open; mock-ups at [the grass readability page](../../reports/designs/2026-12-22-grass-readability.html) (2026-12-22; my pick C (a pale patch of trodden ground under a loose item outdoors); patches in its folder), waiting for the owner's pick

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
