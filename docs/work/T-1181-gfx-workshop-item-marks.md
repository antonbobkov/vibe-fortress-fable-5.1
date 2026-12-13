# T-1181 — A workshop standing on goods wears an orange diamond on every tile

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 3 · **Size:** S · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

23 § Items: on a building's tile the building is drawn over the tile's items, and "a small mark over the building says they lie there" (`mark:items`, a diamond in the top item's colour at the tile's front corner). The rule is made per tile. A workshop is nine tiles, and a workshop built in a stockpile (or whose inputs are brought to it) has goods on most of them, so it shows up to nine orange-brown diamonds in a grid.

- **Reference fortress:** the carpenter's and the craftsdwarf's workshops stand in the stockpiles by the wagon. Each reads as a grey flagstone square with a diamond on every tile and a small bench in the middle; the diamonds are the brightest thing on it (`out/t-playtest-10-shots/x-carpenter-z4-frames/000.png`, `x-forge-z4-frames/000.png`, zoom 4; `c09-ref-shops-z3-frames/030.png`, zoom 3).
- The workshop's own pieces (the bench, the anvil, the trough) are small on its floor, so the marks compete with them, and a player looking for "which workshop is this" reads dots.

## What to do

Mock-ups first, then the owner picks:

- **A.** One mark per building, at the front corner of its footprint's front tile, when any of its tiles has items (Look and the workshop panel list them).
- **B.** No mark on a workshop's tiles: a workshop's goods are its inputs and outputs, which its panel shows. Keep the mark for furniture, statues and doors (one tile each).
- **C.** As today, but the mark is drawn at half the alpha on a workshop.

Glyph mode unchanged.

## Spec

23 § Graphical mode › Items (the `mark:items` sentence).

## Tests

Unit (`test/unit/render/iso/`): a 3 × 3 workshop with items on all nine tiles draws one `mark:items` (A) or none (B); a chair on a tile with an item still draws its mark. Graphics goldens with workshops in stockpiles (`iso-reference-*`) re-recorded and named.
