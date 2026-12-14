# T-1194 — A hill above the view's level is one blank grey slab: by day a car park, by night a black hole again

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
