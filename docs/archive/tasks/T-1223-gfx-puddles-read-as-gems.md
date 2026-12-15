# T-1223 — After rain or a thaw the meadow is dotted with blue pebbles

**Closed:** 2026-12-15, in af5e7763.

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

## Options

Mock-ups 2026-12-14 (branch `t-pt12-look`): `reports/designs/2026-12-14-playtest-12-looks.html` § 3, pictures `out/t-pt12-look-mockups/puddles-*.png`. Play-test 12's `pt12a-d5` save played on to day 7 at noon (four days after the thaw) on master, zoom 2 at the wagon and the farm plots and zoom 1, each drawn by the game at 1920 × 1080 with `src/render/iso/layers/terrain.ts` and `src/render/sprites/art/tiles.ts` patched as Vite loads them (mock-up code on branch `t-pt12-look-mockups`).

Why they read as pebbles: the pool is drawn whole in `water_1`, the brook's palest blue, with a darker lip along its far edge, so it is a lighter, saturated oval with an outline, the way an item is drawn; on wet grass one tile in 8 has one, on mud one in 3.

| | What changes | Cost |
|---|---|---|
| Now | Hard light-blue ovals with a dark lip; hundreds of blue dots at zoom 1 | — |
| A | A flat pool: no lip, the body darker than the ground (its colour 30% of the way to the water), see-through at 0.85, and a short light glint (the water lightened) over it: a wet patch catching the light | the pool's texture and a glint frame in `tiles.ts`, the tint in `floor()`; wet-meadow goldens |
| B | Fewer: one wet grass tile in 24, one mud tile in 9 | two constants (`ISO_PUDDLE_ONE_IN`, `ISO_MUD_PUDDLE_ONE_IN`); drying sooner after a thaw is a weather change (07), not mocked up |
| C | A and B | both |

**Recommendation: C.** A alone stops them reading as objects (a dark patch with a glint reads as water standing on the ground); B takes the sprinkle off the zoom 1 meadow. On a farm plot's mud A's pool is a dark grey patch: still a little stone-like, so the build should try the mud's own colour, darkened, under the glint.

## Decision

2026-12-15 (orchestrator, a play-test finding): **C**. A flat pool with no lip, darker than its ground, with a small glint, and fewer puddles (1 in 24 on grass, 1 in 9 on mud). On farm-plot mud, use the mud's own colour, darkened.

## Done

2026-12-15 (branch `t-pt12-looks-build`): C built. `tile:floor/puddles` is the flat pool (`idle`, one shade, `POOL_LEVEL` 0.46, no lip) and its glint (`glint`, a short line the row in from the far edge across the middle half), tinted apart: on wet grass the grass's colour 30% toward `water_1` (`ISO_PUDDLE_WATER_MIX`), on mud the mud's own colour (the level darkens it), at 0.85 (`ISO_PUDDLE_ALPHA`); the glint `water_1` 35% toward white (`ISO_PUDDLE_GLINT_LIGHT`). One wet grass tile in 24, one mud tile in 9. Spec 23 § Terrain pictures and the constants. Tests `t1223-flat-puddles.test.ts`; `t1198-puddles.test.ts` reads the glint for the blue and the pool for the counts. Before/after at 1920 × 1080: `out/t-pt12-looks-build-shots/puddles-z2-*-crop.png`, `puddles-z1-*.png`.
