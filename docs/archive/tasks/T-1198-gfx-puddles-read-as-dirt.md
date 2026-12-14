# T-1198 — The puddles on wet grass read as brown dirt or blood, not water

**Closed:** 2026-12-14, in c9677575.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 5) · **Size:** S · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

On one wet grass tile in `ISO_PUDDLE_ONE_IN` (3) the terrain layer draws `tile:floor/puddles` tinted in the mud colour (23 § Graphical mode › Terrain). On the darkened meadow they are small red-brown blots, a few to a tile, with no highlight: they read as dirt, dung or spatter, not as standing water. After a rain they cover a third of the surface for days.

- `out/t-playtest-11-shots/p03-d10-z2.png`, crop `k-wet-meadow-crop.png` (zoom 2, by day);
- `u03-wagon-z4.png` (zoom 4, by night): brown splotches round the logs;
- `y02-d20-z1-day.png` (the scripted fortress `pt11-a`, day 20, zoom 1): the dots over the top of the map;
- `y09-raid-d115-z2-frames/040.png` (`pt11-a`, the raid of day 115 at night): the meadow round the raiders speckled with them.

## What to do

Mock-ups first (the `pt11-a` meadow after rain at zooms 1, 2 and 4, by day and night), then the owner or the orchestrator picks:

- **A.** Water, not mud: the puddles in a dark grey-blue with a one-pixel pale glint on their far edge (the sky's reflection), darkened at night as the ground is.
- **B.** Fewer and larger: one tile in 8, one puddle a tile, in the mud colour lightened a step toward grey, so it reads as a wet patch.
- **C.** No puddles: the wet tone alone says the meadow is wet.

Glyph mode unchanged.

## Mock-ups

Branch `t1198-mockups` (not for master): `node test/mockups/t1198/run.mjs [outDir]` draws Now and each option with the game's own iso renderer, the puddle art (`tiles.ts`), the terrain layer and `ISO_PUDDLE_ONE_IN` patched as Vite loads them, from play-test 11's saves (copied under `test/mockups/t1198/saves/`). Pictures in `out/t1198-shots/` (`t1198-<option>-<view>.png`; one labelled 1280 x 800 sheet per view, `t1198-sheet-<view>.png`, the sixth cell D closer); `t1198-sheet.png` is the meadow at zoom 2 by day. Views: the scripted `pt11-a` on day 20 (its meadow wet since the first rains; it stays wet for months), at noon and at 1 a.m., zoom 1 (`meadow-z1-*`), 2 (`meadow-z2-*`) and 4 (`meadow-z4-*`); the browser fortress `pt11a` on day 10 at 8 a.m. (the finding's own `k-wet-meadow-crop.png`, `browser-z2-day`); and `pt11-a` on day 50 at noon, bare outdoor ground under mud beside the wet meadow, zoom 2 and 4 (`mudfloor-*`). No dug floor indoors had mud in any save; mud on bare ground draws as the mud tile, whose own puddles are drawn in the mud colour, so the options that make puddles water treat them too. Night darkens every option's puddles as it darkens the ground (the tile's light steps on the tint).

- **A, water, not mud** (as written above: the same small puddles, 2 to 4 on one wet tile in 3, in a dark grey-blue, a one-pixel pale glint across the middle of each one's far edge; the mud tile's puddles the same). Pros: no longer dirt or blood; the smallest change. Cons: at zoom 2 and 4 a grey-blue blob with a lit top edge reads as a pebble or a loose stone (`t1198-sheet-meadow-z4-day.png`), not water; on the muddy ground (`mudfloor-z2-day`) it is a field of gravel; at zoom 1 it is a grey speckle.
- **B, fewer and larger** (one tile in 8, one larger puddle, the mud colour lightened toward grey). Pros: much calmer, the meadow reads as a meadow. Cons: the big dark grey-brown blots read as holes or bare earth patches, still not water; mud's own puddles unchanged.
- **C, no puddles** (the darker wet tone alone). Pros: the cleanest; nothing to misread; less drawing. Cons: rain leaves no mark but the tone, which at zoom 1 by night is hard to tell from dry grass; the darker meadow can read as shade.
- **D, the brook's blue** (added: one uneven pool, three round lobes, on one wet tile in 5, in the water ramp's shallowest colour, `water_1`, the brook's own; its far edge a pixel darker (the bank's shadow), a one-pixel glint a row in; on mud tiles the same pool on one tile in 2, their own dark puddles left out). Pros: reads as standing water at every zoom, by day and by night, because it is the colour the map already uses for water; fewer spots than now, so the meadow is less busy; the muddy ground reads as a rained-on field. Cons: the brightest of the options, so a wet meadow at zoom 1 is dotted blue (`meadow-z1-day`); in the browser fortress the blue-fruited shrubs sit near them and share the blue at zoom 2; on mud one tile in 2 is dense (one in 3 would be calmer; a constant to tune).
- **Now**: 2 to 4 small dark red-brown blots on one wet tile in 3.

**Pick: D**, with C as the fall-back if any blue on grass is too loud. To build: the puddle art becomes D's pool (one, uneven, dark far lip, glint), tinted `water_1` from the palette; `ISO_PUDDLE_ONE_IN` 5; the mud texture loses its own puddles and a mud tile shows the pool on one in `ISO_MUD_PUDDLE_ONE_IN` (2, new) by the same hash bits; spec 23 › Terrain (the wet grass and mud sentences) and § Tuning constants. Glyph mode unchanged. Graphics goldens with rain or mud in view move.

## Decision (2026-12-14, orchestrator)

**D, calmed down**: the brook's blue (`water_1`), one uneven pool a tile with a dark far lip and a one-pixel glint, on one wet grass tile in 8 (`ISO_PUDDLE_ONE_IN` 8) and one mud tile in 3 (`ISO_MUD_PUDDLE_ONE_IN` 3); the mud picture loses its own dark puddles. Glyph mode unchanged.

## Spec

23 § Graphical mode › Terrain (the wet grass sentence); § Tuning constants (`ISO_PUDDLE_ONE_IN`).

## Tests

Unit (`test/unit/render/iso/`): the puddle picture's tint is the chosen colour; graphics goldens with rain in view move, glyph goldens and world hashes do not.

## Progress

- Built (Decision above): `tile:floor/puddles` is one uneven pool (three lobes) with a darker far edge and a one-pixel glint the row in from it, tinted `water_1`; the mud picture has no puddles of its own; the terrain layer draws the pool on one wet grass tile in `ISO_PUDDLE_ONE_IN` (8) and one mud tile in `ISO_MUD_PUDDLE_ONE_IN` (3, new). Spec 23 › Terrain pictures and § Tuning constants. `ISO_MUD_PUDDLE_ONE_IN` is imported on a line of its own in `layers/terrain.ts`, so the import line `t-gfx-hill` rewrites merges cleanly.
- Test `test/unit/render/iso/t1198-puddles.test.ts` (fails without the change: brown tint, no pools on mud, the old art's shades, the mud's dark puddles). No golden has rain-made mud in view, so none moved; glyph goldens and world hashes unchanged.
- Before/after in `out/t1198-shots/`: `t1198-before-after-meadow-z1-day.png`, `-meadow-z2-day.png`, `-mudfloor-z2-day.png` (before: master's Now stills; after: this branch).
- Gates: CI 49321425325 green (e2e: 60 passed); origin/master d2267f30 already in.
