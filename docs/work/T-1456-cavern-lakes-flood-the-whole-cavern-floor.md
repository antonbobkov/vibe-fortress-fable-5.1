# T-1456 — Cavern lakes are made as standing columns of water: once woken they spread over the whole cavern floor, too deep to walk

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 2) · **Severity:** major (the cavern a cavern-rich site is built around becomes a shallow sea; its farm, its gathering and the stair's foot drown) · **Size:** M · **Needs:** — · **Status:** open

## Why

Stonetor (`deep-102-1` (24,31)): alpine, no soil, no trees, no surface water, Fungal Depths. The site summary says "Farm in a cavern … graze in a cavern" and "dig down to a cavern lake". Glyph mode, save `cavern-su9-y1-flooded.deepholm` (kept out of git; pictures `cavern-lake-spring-9` and `cavern-flooded-summer-9`).

- **Spring 9.** My stair reached Cavern 1 (floor z17). At z18 the cavern showed a lake in the middle and dry, moss-covered floor around it (picture 1). The floor by the stair was dry: I zoned a 15-tile dimcap farm at (56..61, 50..53, z17) on "Cave loam floor, moss", and designated 31 glowcaps to gather.
- **Spring 14–15.** I dug one rock tile beside the stair's foot to enter the cavern. From Spring 15: "A waterfall's mist fills the cavern" twelve times.
- **Summer 9.** The test hook's map reader, read only: of Cavern 1's 5,337 floor tiles at z17, 3,112 held water and 2,286 held 4/7 or more, the level that blocks walkers (`FLUID_DEEP_LEVEL` 4; 22 § Passability). The farm held 5/7 and 6/7, the stair's foot 4/7. The gather jobs sat "open 18 days"; a fishing zone dragged over the shore found "none of the 527 tiles qualify". Picture 2: the cavern a dark-blue sheet wall to wall.

Cavern 2 (z10, not yet breached) shows the cause, as generated:

| Level | Water tiles | Units | Tiles with a dry open side |
|---|---|---|---|
| z12 | 1,047 | 7,329 | 269 |
| z11 | 1,065 | 7,455 | 271 |
| z10 (floor) | 1,307 | 9,149 | — |

The third site showed it again without any breach. Amberreach (`deep-102-1` (36,6), savanna, Deep Well: "The first cavern is mostly a lake"): my stair stopped at z24, and the cavern's ceiling is z23. By Winter 8 its lake had come down anyway (I could not tell what woke it), and "A cave crawler has drowned. x4", "A giant cave spider has drowned." Then "Miasma spreads from 2 rotting cave crawler corpses in the halls." Water tiles, read on Spring 1 and on Winter 25:

| Level | Spring 1 | Winter 25 |
|---|---|---|
| z19 | 3,652 | 1,343 (2,509 units) |
| z18 | 3,603 | 6,100 |
| z17 (floor) | 3,517 | 5,794 (40,522 units, all but full) |

`carveTier` (`src/systems/terrain/generate/caverns.ts`) fills each lake floor tile with full water "up to one above the band's lowest open level", as 03 § Local map generation, stage 6, says. On the lowest floors that is a column three levels tall standing in open air, its sides held by nothing. The fluid sim leaves it until a dig wakes the body (04 § Waking a body); then the columns fall and spread. 18 % of the floors × 3 levels × 7 units comes to about 3.8 units over every floor tile: just under, and in the low parts over, the depth that blocks a dwarf. A cavern with `deep_well` (60 % lakes) would be worse.

## What to do

Decide:

- **A. Make lakes that already stand still.** Fill a lake to the level it would settle at: water only on the lowest floor tiles of a basin (a floor tile whose cardinal neighbours on its level are lake or wall), at 7/7, one level deep. Pro: what the player sees at the breach is what stays. Con: fewer and smaller lakes; the lake percentage needs a new meaning.
- **B. Settle the fluids at generation.** Run the water rules on each cavern band to rest before the map is handed over (as rivers are made level, 03 stage 2), then hash. Pro: keeps today's water volume and shapes from noise. Con: the settled cavern is still a shallow sea unless the volume is cut, and the run costs generation time.
- **C. Cap the volume.** Keep the columns but fill only the floor level (no `lowestOpen + 1`), so the spread is at most 18 % × 7 ≈ 1.3 units a floor tile: wading water, not deep. Pro: one line. Con: lakes still spread into a film over the cavern; mist and mud everywhere.

My pick: **A**, with a generation test.

While there: Amberreach's lines about the drowned crawlers and their miasma came from a cavern nobody had found (at z17 the map was all "Undiscovered", picture `savanna-cavern-undiscovered`), and "in the halls" placed them in the fort. A death or a miasma on an undiscovered tile should not be announced, or not as "in the halls".

## Decision

2026-12-22, orchestrator (the owner is away and asked for my judgment): **A**, the file's pick: lakes are made already at rest, water only on a basin's lowest floor tiles, at 7/7, one level deep, with a generation test; the lake percentage is given its new meaning in 03. And the "while there": a death or a miasma on an undiscovered tile is not announced. A paired sweep.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` (§ Local map generation, stage 6: cavern lakes).
- `docs/02-systems/04-fluids.md` (§ Sources and sinks in play: "Generation holds all of a map's water at one level below its banks"; it should cover caverns).

## Tests

- A generation test: on several seeds with `fungal_depths` and with `deep_well`, run the water rules on each cavern band for a season after carving; the share of cavern-floor tiles at `FLUID_DEEP_LEVEL` or more must not grow by more than a few percent.
- A paired sweep: cavern farming and gathering rise on cavern-rich sites.
