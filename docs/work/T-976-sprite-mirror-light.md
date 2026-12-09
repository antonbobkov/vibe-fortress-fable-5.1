# T-976 — Mirrored facings light the wrong side

**Source:** [T-947's work file](../archive/tasks/T-947-art-furniture.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

The atlas shows facings 1 and 2 as a drawing flipped left to right (T-931's decision on facings). A flip swaps the screen's lower-left and lower-right faces, so a mirrored box shows its brighter face (+v, 0.8) on the right and its darker one (+u, 0.6) on the left: the sun moves with the camera's turn. On T-947's sheet this is plain on every furniture picture: a table seen at facing 1 is lit from the other side. For a symmetric thing (one drawing) the flip is not even needed.

## What to do

In `src/render/sprites/atlas.ts` (the atlas core): either draw every facing (four drawings, no mirrors) for sprites that ask for it, or let a `facings: 1` sprite be shown unflipped in every facing, or re-light mirrored frames by swapping the two side shades. Choose by the atlas's bytes (T-947's 61 sprites use 260 frames on one page) and 23 › Animation and facings' "two drawn and two mirrored"; amend 23 if the rule changes.

## Tests

A box sprite shown at facings 0 and 1 has its lighter side face on the same screen side.

## Decisions

- **Both of the cheap options, chosen by what a drawing reads.** `raster.ts`'s `FACE_LIGHT` became getters that count their reads and can be swapped (`drawMirrorLit`). The atlas draws each frame once; if the drawing read a side face's light it is "lit by side": a two-drawing sprite then has its mirror drawn a second time with the two sides' light swapped and flipped (its own frame in the pages), and a one-drawing sprite is shown as drawn in every facing (it is symmetric; T-947's note). A drawing that reads no side light (creatures, gear, fx, items drawn by pixels) keeps the plain flip, so a one-drawing arrow still points both ways.
- **Bytes.** The relit mirrors are 911 frames, almost all the workshops' pieces (34 × 72): the game's atlas went from 8 pages (32 MB) to 10 (40 MB), inside performance-budget's 64 MB. Tiles, items, plants and fluids, which are never shown mirrored, cost nothing (one drawing). Trimming frames to their drawn bounds would win the bytes back: T-NEW-atlas-trim-frames.
- One-drawing buildings whose states are not symmetric (a hatch's open lid, a sprung trap) no longer swap sides with the camera's turn: T-NEW-one-drawing-states-turn.
- 23 › The sprite atlas › Animation and facings says the rule; graphical-mode.md's `SpriteDef` sketch and `registry.ts` too.
- Tests: `t977-sprite-colour.test.ts` (a box's lighter side on the left at facings 0 … 3; a one-drawing box shown as drawn; the bed, chest and forge relit). `atlas.test.ts`'s mirror test now uses the melee sprite (drawn without side light, still flipped); `t939-buildings.test.ts`'s workshop mirror compares the shape, not every shade.
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
