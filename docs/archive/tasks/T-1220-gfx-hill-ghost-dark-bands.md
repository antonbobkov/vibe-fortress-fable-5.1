# T-1220 — The hill-top ghost is broken by dark hatched bands and reads as roads

**Closed:** 2026-12-15, in af5e7763.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 5) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1194 (option B) ghosts a hill's top over the cut where the view's level runs under it. On the first screen of a new fortress (Coldford, hills) this holds up as a green see-through area with faint trees, but:

- Inside the ghost, rows of near-black hatched slate diamonds run in saw-tooth bands and single steps along the ghost's edge (`out/playtest-12-shots/k-hill-ghost-checker.png`, from `g02-pan-hill.png`; `e12-arrival-z1.png`). They are the rock cut where the ghost has nothing over it (not probed which tiles; they follow the ground's steps, not any feature the player can use).
- At zoom 1 the long ghost ridges with their dark zig-zag spine and the candy-striped rims (soil layers per tile, tan and brown) read as roads or glass walkways across the map (`e12-arrival-z1.png`, `c01-surface-z1-4x-night-to-day-frames/040.png`, crop `k-arrival-band.png`).

## What to do

Mock-ups of the arrival view at zoom 1 and 2 (the `pt12-a` save `out/playtest-12-shots/pt12a-d5.deepholm`), then a pick:

- **A.** The rock cut under a ghost takes the ghost's tint (no near-black hatch), so the ghost is one even area; a hidden cave keeps its rock mark.
- **B.** As A, and the rim's soil stripes drawn as one band in the hill's soil colour.
- **C.** Keep it.

## Spec

23 § Graphical mode (the cut and the hill-top ghost, after T-1194).

## Tests

Goldens of the arrival view if a change is picked; the frame budget at zoom 1 as T-1194 measured it.

## Options

Mock-ups 2026-12-14 (branch `t-pt12-look`): `reports/designs/2026-12-14-playtest-12-looks.html` § 1, pictures `out/t-pt12-look-mockups/hill-*.png`. Play-test 12's `pt12a-d5` save played on to day 7 at noon on master after T-1214, zoom 2 (the hill south-east of the wagon) and zoom 1 (the arrival view), each drawn by the game at 1920 × 1080 with `src/render/iso/layers/terrain.ts` patched as Vite loads it (mock-up code on branch `t-pt12-look-mockups`, not for master).

What the marks are (probed on the save):

- The near-black bands are cut tops whose column reaches a **ramp** first: the hill's slope steps up a level there, and `hillGround` takes only a floor or a plant's or boulder's ground, so those tiles keep the bare slate hatch. They follow the hill's steps, so they run in saw-tooth lines.
- The striped rims are the **outdoor ramps on the view's level** (the slope from the meadow up onto the hill), drawn as bare ground in each tile's own soil (loam, sand, clay), so they alternate brown, tan and red, tile by tile.

| | What changes | Cost |
|---|---|---|
| Now | Black bands in the ghost; striped rims; long ridges read as roads at zoom 1 | — |
| A | A ramp over the cut ghosts as the hill's ground (the meadow's grass): the bands go, the ghost is one area | `hillGround` takes an outdoor ramp; its ground gets the grass flag; spec 23 one clause; hill goldens |
| B | A, and the outdoor ramps in one soil brown | as A plus the ramp's tint; at zoom 1 the ridges read even more as dirt roads with kerbs |
| C | A, and an outdoor ramp takes its grassy neighbours' grass (`tile:ramp/grass`, which exists): the rims become green banks | small (a meadow-grass rule for ramps, as plants have); every surface ramp turns green (goldens with outdoor ramps) |
| D | C, and the ghost stronger (ground 0.7, plants 0.5, from 0.45 and 0.3) | two constants; the cut's hatching shows less, so a ghost reads a little more like the view's own ground |

**Recommendation: C.** A alone removes the bands (the main fault) for a few lines; C also turns the striped rims into grassy banks, so a hill reads as raised meadow and not as a road with kerbs. B makes the road look worse. D's stronger ghost blurs the "this is above your level" cue T-1194 chose 0.45 for, for little gain once the bands and stripes are gone.

## Decision

2026-12-15 (orchestrator, a play-test finding): **C**. Ramps under the hill ghost are drawn as grass, and outdoor ramps take their neighbours' grass, so the rims read as green banks. Hill goldens and any golden with surface ramps change.

## Done

2026-12-15 (branch `t-pt12-looks-build`): C built. `hillGround` takes a ramp, and the ghost draws a ramp's ground as the ramp's own surface grassed by the ramps' rule; an outdoor ramp with no grass of its own takes the grass (dry, wet) of the first outdoor grass among its side neighbours on its level, then on the level above, then its diagonal neighbours (a ramp between trees has no grass at its sides; the mock-up's fallback of grass for every outdoor ramp would also green a desert's). A ramp with no grass round it stays bare. Spec 23 § The cut and § Terrain pictures. Test `t1220-ramp-grass.test.ts`. Before/after at 1920 × 1080: `out/t-pt12-looks-build-shots/hill-z1-before.png`, `hill-z1-after.png`, `hill-z2-before-crop.png`, `hill-z2-after-crop.png`.
