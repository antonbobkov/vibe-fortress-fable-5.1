# T-1183 — The halls are lit evenly grey: a hearth, a forge or a candle lights nothing round it

**Closed:** 2026-12-13, in 808275d3.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 5 · **Size:** M · **Needs:** nothing; option picked · **Status:** open

## Why

23 § Graphical mode › Lighting: "the underground is never darkened" (the player sees what the dwarves know). So every dug hall is the same flat blue-grey from wall to wall, day and night. A hearth's flames, a forge's embers and a candle's wick are drawn in their glow layers, bright, but the floor, the walls and the dwarves beside them take no light from them.

- **The hearth hall** of the scripted fortress on day 150: the fire is the brightest thing on screen and the chairs round it are as grey as the corridor (`out/t-playtest-10-shots/c06-d150-hearth-frames/000.png`).
- **The workshop hall** (`c05-d150-shops-z3-frames/040.png`): a forge, a smelter and a kiln burning, and the floor round them the same tone as the empty corners.
- **Played halls** (`d09-halls-hearth-frames/040.png`): the hearth's own square is warm stone, but the nine dwarves sheltering round it, the chairs and the room's walls take no light from it.
- **A grass fire on the surface at night** (`d16-halls-fire-frames/030.png`): the flames are bright, the night-dark grass and trees round them stay dark. A fire is the one light outdoors at night, so option A should cover burning tiles too.

The halls are where a player spends most of the game; one even tone makes them read as a plan, not a place. The Light overlay already knows which tiles are in comfort light (14's `comfortLightAt`).

## What to do

Mock-ups first, then the owner picks:

- **A.** A warm pool: the tiles in comfort light (the hearth's square, lamps, burning candle stands, lanterns) and those within two tiles of a burning workshop take a warm tint on their floor and the faces that look onto them, strongest at the source, fading over two tiles. Nothing is darkened, so the rule "the underground is not darkened" holds.
- **B.** A and a gentle shade: underground tiles out of any light are drawn a quarter step darker, so the lit places stand out. Changes what "not darkened" means; the spec's reason (the player sees what the dwarves know) still holds, as nothing is hidden.
- **C.** Flicker: A, with the pool's strength moving a little on the animation clock (off with Reduced motion).

Mind the layer cache: the pool is static (built with the chunk's layers, keyed by the lights it holds), so a still frame costs nothing new; a candle lit or put out dirties its chunk.

## Spec

23 § Graphical mode › Lighting; § Tuning constants for the pool's colour, reach and strength.

## Tests

Unit (`test/unit/render/iso/`): a floor tile beside a burning hearth is drawn warmer than the same floor four tiles away; with no light source the hall's floor is drawn as today. Graphics goldens of the halls re-recorded and named; glyph goldens byte-identical.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1183/run.mjs` (branch `t1183-mockups`, not for master) loads the scripted fortress's day-150 save (`three-years-p4-1-day150`) and `played-halls` headless and draws the map with the iso renderer through the raster backend at 1280 × 800, zoom 2 and 1: the hearth hall (hearth, candle stand) at 1 a.m. and at 8 a.m., the workshop hall (forge, smelter, kiln, kitchen, wood furnace) at 1 a.m., and `played-halls`' grass fire (the `fire` clip scene, 150 ticks on) at 3 a.m. and by day. The options are one Vite transform of `renderer.ts`'s `stepsOf` and `palette.ts`'s `dim`: a tile's lighting steps carry its light as well as its darkness, so everything the tile's steps dim (floors, walls, furniture, goods, plants, creatures) takes the light, with no layer file touched. Each tile's light (0–1, in eighths) is a flood from each source over the open tiles of its level, a smooth fall to nothing at its reach (hearth 4.5 tiles, burning workshop 3.5, candle stand or lantern 2.5, burning tile 3.5); a wall or a shut door stops it and takes half the light of the floor before it. A lit tile's tints are screen-blended toward the fire's orange and their green and blue held back a little; outdoors at night the light also lifts the night's step (up to 85 %). Pictures in `out/t-gfx-light-shots/t1183/` (`<scene>-z<zoom>-<option>.png`), and `sheet-1183.png` puts Now, A, B and C's two frames side by side, a row a scene and zoom (half size; full pictures beside it).

- **Now.** Every hall the same blue-grey from wall to wall; the hearth's square and its 2-tile glow are warm, the chairs, cats and dwarves round it corridor grey; the forge's and kiln's own embers glow, the floor round them does not; the grass fire lights nothing.
- **A. A warm pool, nothing darkened.** The hearth hall reads as a warm room, the workshop hall's middle (five fires) as a lit work floor with cool corners; the grass fire lifts the night round it and lights the trees and the wagon's side. *Pros:* keeps 23's "the underground is never darkened"; all of it lives in the static layers (the light is part of the tile's steps, worked out when its chunk is built), so a still frame costs nothing new; at zoom 1 it still reads. *Cons:* by itself the pool is mild underground (the halls are already at full light, so the warm tiles can only get a little brighter); the light falls in whole tiles, so its rings show as tile steps on a plain floor; a wall's cut top takes the light with its faces.
- **B. A and a gentle shade.** The underground tiles out of every light are drawn half a lighting step darker (× 0.74). The lit hall now stands out of a dim fortress; corridors and empty bedrooms recede. *Pros:* the clearest "this is a place": you see where the fires are from zoom 1; the same static path and cost as A (the shade is one more tint per material, made once). *Cons:* changes what 23 says (the reason, that the player sees what the dwarves know, still holds: nothing is hidden, only dimmer); unlit rooms (bedrooms, stockpiles) get a little murkier; the darker picture asks whether candle stands should be easier to come by.
- **C. B with flicker.** The light's strength moves on the clock (here 0.8 and 1.15 of B's), off with Reduced motion. *Pros:* fire looks alive. *Cons:* the flicker is the expensive part (below); the two frames differ only by a ring of tiles, which at zoom 1 is a shimmer of tile edges.

**Frame cost (zoom-1 budget 8 ms; T-1115 measures 13.9–15.1 ms at zoom 1 on the reference fortress already).** A and B add nothing to a still frame: the light map is built with the chunk's static layers (a flood of at most ~60 tiles a source), and the chunk is dirtied when a light starts or stops (a candle lit or burnt out, a workshop built, a tile catching fire: events the layers already hear, plus 05's burning tiles, which the fluids layer already lists each frame). The new costs are tinted frames: a warm part (8 levels) × materials seen near a light, made once into the tint pages, and a creature walking through a pool asks for its tinted frames at each part it crosses (bounded by quantising to 4 parts for creatures if that shows in the measurement). C cannot go through the tints without rebuilding every lit chunk's layers at each flicker step, far over budget; done as two cached variants of each lit chunk it doubles their memory, and done as a moving floor wash at `TileLayer.Overlay` (as the stains) it costs a redraw of every standing picture over each washed tile each frame, which at zoom 1 with many candle stands is the kind of cost T-1115 is cutting. The hearth's own 2-tile glow already pulses on the 1000 ms clock and stays.

**Fit with the renderer.** Lighting today is a whole number of parts of a step per tile (`stepsOf`, `palette.dim`): the outdoors' night, gloom and fog, none underground. A and B extend that same number into a pair, darkness and light, so no layer changes how it draws: `stepsOf` would answer the tile's light from a map kept with the chunk's layers, and `palette.dim` (or a sibling `light(color, steps, part)`) would warm the colour. The mock-up's code of a part as `1000 × part + steps` is a hack for the mock-up only; the real change would carry the part in `LayerTile` beside `steps`.

**Recommendation: B**, without flicker (C) for now. The shade is what makes the light read: in A the halls are already at full light, so the pool can only warm them a little, while B shows from zoom 1 where the hearth and the workshops are, at no per-frame cost, and keeps nothing from the player. Tune the shade (half a step here; the work file's quarter step is gentler) and the reaches with the owner's eye. If the owner wants 23's "never darkened" kept, A is the safe step and B can follow.

## Progress

2026-12-13 (t-gfx-light): mock-ups made and the pick written; waiting for the owner. Next: on the pick, carry the light part in `LayerTile`, the light map per chunk (built with its layers, dirtied by the light buildings' and burning tiles' changes), the warm tint in `palette`, the unit test of "What to do", and re-record the graphics goldens of halls.

2026-12-13 (t-gfx-light-impl): built (option B, no flicker): `render/iso/fire-light.ts` (sources, flood, `FireLight` cache dirtying the chunks whose light moved), `LayerTile.light` and `palette.lit`, the underground shade, `IsoRendererOptions.fireLight`; spec 23 and graphical-mode.md updated; unit test `t1183-fire-light.test.ts`; ten render tests' colours now expect the shade. Then: each source's flood kept, a tile's change floods again only the sources that reached it; a room's floor under the surface counts as underground (only a block under the open sky or a tile beside the outdoors is spared the shade); fifteen iso goldens re-recorded and looked at. Zoom-1 measurement, run 49149456553 (fire light a, none b, frame by frame in one run): reference fortress at 4× fire light 11.48 ms vs none 11.54 (b less a +0.08 ms), still 6.57 vs 6.87 (+0.16); played-halls at 4× 3.70 vs 3.43 (−0.30, within the ±0.3 pairing noise), still 2.57 vs 2.55 (−0.01). A last run after the underground fix, 49152342548: reference fortress at 4× 8.46 vs 8.56 ms (+0.11), still 4.63 vs 4.23 (−0.13 frame by frame); played-halls at 4× −0.14, still −0.16: within T-1115's pairing noise either way. Pictures in out/t-gfx-light-impl-shots/. CI 49152315078 green (e2e 59 passed). Done.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option B without flicker**: a warm pool round each fire, and the underground outside every light half a lighting step darker. This changes spec 23's "the underground is never darkened"; the owner was shown the sheet and may switch to A. Flicker (C) stays out for the frame budget (T-1115).

2026-12-17, the owner: **no flicker.** The fire light stays steady (option B as built); the flicker question is settled and not to be reopened by look passes.
