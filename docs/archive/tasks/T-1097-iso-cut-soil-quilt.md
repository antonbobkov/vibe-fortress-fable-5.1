# T-1097 — A soil hill's cut is a quilt of three greys over half the first view

**Closed:** 2026-12-10, in de7a47cf.

**Source:** the second graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-2.md)) · **Size:** S · **Needs:** — · **Status:** done

## Why

23 § The cut asks for "one dark plane, faintly tinted by its material and hatched, so all the rock of the level reads as one surface". On a soil hill the materials change from tile to tile (loam, peat and silt mixed by the map generator), and each tile leans `CUT_TINT` toward its own material's colour, so the cut becomes a patchwork of light, mid and dark grey diamonds under the soil stipple. On a new player's first fortress in a hilly taiga the cut covers half the view (the whole lower left at turn 0, two thirds of it at turn 1), so the first picture of the game is mostly this quilt. The quilt stays at noon (it is not the outdoor lighting steps of T-1070) and under snow, where it is the one dark thing in a white field. The glyph map shows the same mix as a brown and grey speckle, so it is not a parity gap, but in pictures it reads as noise, not as a hill.

- Reproduce: `npm run dev`, switch to graphics (`F6`), New world, seed `playtest-2`, size standard, Generate, `Enter` on the start site (Bonepool, taiga), `Enter` to embark the default party. The first view; also `Ctrl+→`.
- Close-up: export that fortress from the Load screen (`e`) and run `npm run record -- --save <file> --center 52,10,30 --zoom 3 --size 960x600 --ticks 2 --every 1 --stills 1 --out out/cut-quilt.png`.

## What to do

- Make the cut of one material class one tone: lean the cut toward the class's colour (or the level's commonest material's) rather than each tile's own material, or lower `CUT_TINT` for soil and stone so neighbouring materials differ by a few levels, not a visible step. Keep veins (`CUT_TINT_VEIN`) and the hatching by class as they are, so ore still reads at a glance.
- Glyph mode unchanged.

## Tests

Unit: two neighbouring cut tiles of different soils differ in colour by at most a small step (say 6 in a channel); an ore vein still differs from the stone round it by its vein tint. Graphics goldens with soil cut re-recorded and named.

## Decisions (made in the task)

- **One tone per material class.** The cut leans `CUT_TINT` toward its class's tone, the mean of the colours of the class's materials (soil, stone, wood, metal …), not each tile's own colour; `CUT_TINT` stays 0.18. Loam, peat, silt, sand and clay all cut in the soil tone; sand and clay keep their own hatching (finer stipple, dashes), so the classes and those two soils still tell apart. A soil hill beside stone shows the boundary as a faint step of tone and a change of hatching. Rejected: the level's commonest material (a scan of the level, and a chunk's layer would change when another chunk is dug); a smaller `CUT_TINT` for soil and stone (the step shrinks but the quilt stays).
- Veins (`ore`, `gem`) keep `CUT_TINT_VEIN` toward their own colour and their marks, so ore reads at a glance against the plane.
- Glyph mode unchanged. Before and after stills of the play-test's embark: `out/t1097-terrain-shots/` (not committed).
