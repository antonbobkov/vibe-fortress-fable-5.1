# T-1423 — Pin the rot, miasma, blasting and generation numbers of 13 and 03

**Closed:** 2026-12-23, in b90dbc1be.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § In the code, no test pins it · **Severity:** tests · **Size:** M · **Status:** open

## Why

13's and 03's tuning tables are mirrored, so their constants are pinned. The rules around them are not: a change to these numbers or comparisons passes every test.

1. **Rot speed**: ×2 above `ROT_HOT_C` and ×½ below `ROT_COLD_C` (`items/rot.ts`): no test puts a perishable above 30 °C or at 0–4 °C; speed 0 in a bag (see [T-NEW flour](T-1409-flour-in-bags-never-rots.md)); the stale stage at 50% (`rot.test.ts` checks stage 1 at about half the time, which passes for any fraction ≤ 0.5).
2. **Miasma**: the tile and its 8 neighbours, for `MIASMA_DURATION` (the test checks the item's own tile).
3. **Cellar**: the temperature bounds are exclusive (`>`/`<` in `cellar.ts`); t554 tests 1 °C and 25 °C, never the bounds.
4. **Portable wealth**: everything `Installed` is left out, rack meat and bed bedding too, not just furniture (`items/api.ts`): unstated and untested.
5. **Blasting** (`terrain/blast.ts`): `BLAST_WOUND_PERCENT` 70 (ceil per part, at least 1), `MISFIRE_WOUND_PERCENT` 35, `BLAST_KNOCK_PERCENT` 15, `BLAST_KNOCK_TICKS`; t829 counts six hits, not their size. A misfire in play (a face below 500‰ knocks down within 1 tile; a slab 3×3×1 from 500‰; kegs spent; job cancelled): only `misfirePermille` and `misfireShape` are unit-tested. Ignition of burnables in the shape and its ring: no test checks a `TileIgnited` from a blast.
6. **Generation**: the volcano's 20 tiles, pipe radius 1–2 and obsidian radius 6 (`generate-deep` checks only that the pipe reaches the surface); cavern open fraction 0.25 → 0.55 by deepness, fungal +0.15, deep well 0.70, lakes 18% and 60%, magma pools 2‰ of radius 2–4; the Sea of Fire pillar threshold 92 and period 6; the vein search bound of 4,096 tiles. These are covered only by world hashes, which say *something* changed, not what.

## What to do

Unit tests at literal values: a perishable at 31 °C and at 4 °C rots at double and half speed; a stale stage at exactly 50%; miasma on a neighbour tile and gone after `MIASMA_DURATION`; a cellar at 2 and 14 °C (by the stated bounds); a blast's wound to a 60-hp torso (42) and a misfire slab's (21); a knock-down lasting `BLAST_KNOCK_TICKS`; a blast lighting a wooden door in its ring; the volcano's distances on 20 seeds; a cavern level's open share within its band. Write the portable wealth rule for installed goods into 13 § Value.

## Spec

- `docs/02-systems/13-items-and-storage.md` § Rot, § Aging in a cellar, § Value; `docs/02-systems/03-terrain-and-mining.md` § Local map generation, § Blasting.

## Tests

As above; none should change a world hash.

## Decision

- **A blast lights burnable tiles, not buildings.** 03 § Blasting lights "every burnable tile" (05's rule: wood built as a tile, grass, trees, burnable soil) in the shape and its ring; a wooden door is a building and is not one, so the test lights a wall built of oak in the ring and not one two tiles out. Spec and code agree.
- **The cellar's bounds are taken in** ("from `CELLAR_MIN_C` to `CELLAR_MAX_C`"), as the code's `>`/`<` does: 2 and 14 work.
- **Portable wealth leaves out every `Installed` item**, a bed's bedding and pillow and what dries on a rack as well as furniture: written into 13 § Portable value and its interface line.
- The volcano's 20 tiles were pinned by T-1417; the vein search's 4,096 tiles is left to the world hashes (a vein that large is not a unit test).

## Progress

Done on t-pins-1222b: `test/unit/t1423-items-and-terrain-numbers.test.ts` (13 tests): rot at 1, 4, 5, 20, 30 and 31 °C; stale and rotten an hour either side of half and the whole time; miasma on the 8 neighbours and clearing `MIASMA_DURATION` after; the cellar at 1.9, 2, 14 and 14.1 °C; portable wealth without installed goods; a charge's 70% (torso 42) and a slab's 35% (21), a knock-down's 15% and 50 ticks; wood lit in the ring; on 20 seeds the pipe's radius 1 and 2, its obsidian ring and obsidian ground to 6 and not 7; the cavern's open share by deepness and trait; the pillars, lakes and magma pools' numbers.

ci.yml run 51278927976 green on e80bb936b (e2e: 64 passed).
