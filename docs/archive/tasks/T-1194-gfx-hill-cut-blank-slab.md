# T-1194 — A hill above the view's level is one blank grey slab: by day a car park, by night a black hole again

**Closed:** 2026-12-14, in d8e6780f.

**Source:** play-test 11 (`reports/audits/2026-12-14-playtest-11.md`, finding 1) · **Size:** M · **Needs:** a look decision (owner or orchestrator) · **Status:** open

## Why

T-1184 (option A) draws the cut plane, in the block's material, on an undiscovered tile with a discovered block straight above, and T-1188 darkens a cut top within `ISO_CUT_SKY_LEVELS` of the sky at night. Each does what it says: the black pits are gone. But on a site whose wagon stands below a hill, the hill is now the largest shape in the view and carries nothing: one flat slate plane with hatching, no trees, no grass, no edge but the cliff faces round it. The player cannot tell a forested hill from a quarry floor or a lake of rock. At night it darkens with the outdoors and returns close to the black T-1184 removed.

- **The first view of a new fortress** (`pt11-a` in the browser, seed `pt11-a`, the default site, wagon at level 28, the hill at 29): `out/t-playtest-11-shots/e06-arrival.png`, the slab top left, a quarter of the picture; `p04-night-surface-z2.png` at night.
- **The scripted fortress** (`pt11-a`, measure run 49238606069, the wagon on the hill at level 33, its workshops at 32): `y02-d20-z1-day.png` (a band of grey across the whole picture between the workshops), `y03-d20-z1-night.png`.
- **`pt10-a`** (play-test 10's fortress, the case T-1184 was filed on): `c08-pt10a-hill-day-z1-frames/000.png` by day, `c07-pt10a-hill-night-z1-frames/000.png` at night.
- **The played halls' wagon at night**, the hill beside the grass fire: `c09-halls-fire-z2-frames/030.png`, the cut nearly black.

## What to do

Mock-ups first (the three sites above at zooms 1 and 2, by day and night), then the owner or the orchestrator picks:

- **A.** Keep the slab and give it the hill: the cut tile takes a faint tint of the surface straight above it (grass green, sand, snow), so a forested hill reads as green high ground and a bare rock hill as rock. Night darkens it as now.
- **B.** Ghost the hill's top: the surface one level above the view (its grass and plants) drawn at low alpha over the cut, as levels below are drawn under the view; nothing hidden is shown, as only discovered tiles are drawn.
- **C.** Open the first view, and Home, at the highest surface level within a few tiles of the wagon, so a hill beside the wagon is seen from above; the slab stays for a player who goes down.
- **Today** (the slab).

Hidden things must stay hidden: an undiscovered cave and undiscovered rock under a hill must look the same, as T-1184 says.

## Spec

23 § Graphical mode › The cut (undiscovered blocks), Lighting; for C, 24 § Camera (the first view and Home).

## Tests

Unit (`test/unit/render/iso/`) for the rule chosen; graphics goldens with a hill in view move (`iso-arrival` and the like), glyph goldens and world hashes unchanged.

## Mock-ups

Branch `t1194-mockups` (not for master): `node test/mockups/t1194/run.mjs [outDir]` draws each option with the game's own iso renderer, `layers/terrain.ts` patched as Vite loads it (C moves the camera only). Pictures in `out/t-gfx-pt11-shots/t1194/` (`t1194-<option>-<view>.png`, one labelled sheet per view, `t1194-sheet-<view>.png`, each cell the middle 640 × 400 of a 1280 × 800 picture); `out/t-gfx-pt11-shots/t1194-sheet.png` is the arrival at zoom 2 by day. Views: the browser fortress at arrival (zoom 1 and 2 by day, zoom 2 at night), the scripted `pt11-a` on day 20 at zoom 1 by day and night, `pt10-a`'s hill at zoom 1 by day and zoom 2 at night.

The ground a cut top takes in A and B is found by walking up its column through blocks and undiscovered tiles alike, within 3 levels (the mock-up's number; T-1188's `ISO_CUT_SKY_LEVELS` is 2), to the first discovered tile that is not a block, and only if it is outdoor ground (a floor, a plant, a boulder). Nothing of an undiscovered tile is read, so a hidden cave under a hill looks as the rock round it does. Where nothing is found (a taller hill, a building on top) the slab stays.

- **A, a tint of the ground above** (the cut leans 0.35 toward the grass tone, sand or snow above). Pros: one colour per tile, no extra pictures, no frame cost; a forested hill reads as green high ground, a bare one as rock; night darkens it as now. Cons: still a featureless plane, a quarter of the first view with nothing in it; the green slab reads as a lake or a field more than as a hill with trees; the dark tiles where no ground is found (taller parts) make a patchwork (`pt10a-z1-day`).
- **B, the hill top ghosted** (the ground above and its trees and shrubs drawn at 0.45 alpha on the cut). Pros: the hill reads at once as a wooded hill above the view, at every zoom and at night; the cut's hatching still shows through, so it stays clearly "above the view"; nothing hidden is drawn (only discovered outdoor ground). Cons: the hill's plants are drawn twice (once for the level above when it is viewed, once ghosted): more ops on hill chunks, to be measured (T-1115's zoom-1 frame); the ghost trees could be mistaken for trees on the view's level at a glance, though they are pale and sit inside the cliff outline.
- **C, open on the hill top** (the first view and Home at the highest surface within 8 tiles). Pros: no new drawing; the player starts seeing the hill from above. Cons: only moves the problem: on `pt11-a` day 20 it opens two levels above the workshops, with the wagon's level drawn below, and anyone who presses `<` gets the slab back; it changes 24's first view and Home for a case that is not about the camera.
- **Now**: the slab.

**Pick: B.** It is the only option that says what the hill is (a wooded hill above you) and keeps the hidden things hidden; A is the cheap fallback if B's frame cost on a forested hill is too high (measure it in the same run as the base). C is not recommended.

## Decision (2026-12-14, orchestrator)

**B, the hill top ghosted**, made production quality: the ghosted trees must not be mistaken for trees on the view's level (clearly fainter, no shadows or similar), the ghost darkens at night with the hill (T-1188's rule), and a hidden cave still reads as rock. Measure the frame cost on GitHub, paired against the base in one run (graphics suite, zoom 1); above about 0.3 ms at zoom 1, find a cheaper drawing (for example the ghost cached per level).

## Progress

- Built in `layers/terrain.ts` (`hillGround`, `landLevel`, `hillTop`) and `layers/plants.ts` (`ghostPlant`): the ground at `ISO_HILL_GHOST_ALPHA` (0.45), the plants fainter at `ISO_HILL_GHOST_PLANT_ALPHA` (0.3), so the baked shadow under a ghosted tree is a trace (0.3 of it); lit by the cut's own steps (`cutSteps`, T-1196), so it darkens with the hill; the walk is T-1188's (`ISO_CUT_SKY_LEVELS`, through blocks and undiscovered tiles), so a ghosted cut is always lit as the outdoors.
- Found while building: the mock-up's rule ghosts every cut top within two levels of the ground, so the first two levels under the land (where a fortress digs its first halls) showed a faded copy of the surface over all their rock (the reference fortress at levels 25 and 26: 8757 of 8765 cut tops). Not shown in the mock-ups and against the cut's purpose (the rock one dark plane, the dug rooms lit on it). Judgement: the ghost is drawn only on the land's level, one on which at least `ISO_HILL_LAND_SHARE` (0.4) of the map's columns are outdoor (the play-test hills' levels: 0.64 to 0.83; levels under the land: 0 to 0.27).
- Hidden caves: the cut's section rule now counts an undiscovered open tile above a wall as not open (it was drawn with its natural top, unlit at night, and would have shown as a hole in the ghost); a hidden cave under the hill's ground or under its rock draws the level op for op as hidden rock (unit test).
- The frame measurement's switch `hillGhost` (`src/render/iso/hill-ghost.ts`) for the paired trial.
- Measured (Measure run 49277187672, graphics suite with `GRAPHICS_HALLS=1`, the trial `T-1194 hill ghost (a) or none (b)` frame for frame on one world at zoom 1): the reference fortress at 4× +0.01 ms (b less a; no hill on its view's level), still −0.04 / +0.08; the played fixture −0.04 / −0.28; the played halls on their land's level (level 32, 383 cut tops ghosted) −0.18 ms at 4× and +0.14 still: within the noise and under the 0.3 ms bound, so no cheaper drawing is needed (the ghost lies in the cached static layers; it costs at a layer's build). The run's one failure, the composed-against-reference pixel check, is T-1160's, merged to master after this branch's base.
- Measured again after merging master (Measure run 49296813744, the trial both ways round, as T-1160's): the played halls' ghost costs (0.04 + 0.23) / 2 ≈ 0.14 ms at zoom 1 at 4×, the two fixtures with no hill in view within ±0.2 ms of nothing; the composed frames match the reference backend (0 pixels). The run's one failure is the atlas's warm build over its 1.5 s budget (1584 ms) on a busy runner; this change adds no art.
- Done: closes with T-1196's commit. Before/after pictures and sheets in `out/t-gfx-hill-shots/` (`t1194-sheet.png`, `t1194-sheet-z1.png`).
