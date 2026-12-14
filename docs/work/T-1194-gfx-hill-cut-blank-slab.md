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
