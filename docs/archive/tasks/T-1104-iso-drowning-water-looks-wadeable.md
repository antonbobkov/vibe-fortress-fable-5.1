# T-1104 — Water deep enough to drown in is drawn as water a dwarf can wade

**Closed:** 2026-12-10, in 6fddfc32.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

04 drowns a creature, and 22 closes the tile to walkers, at water level `FLUID_DEEP_LEVEL` = 4 (04 § Step, `CreatureSubmerged`). The graphical map draws water in bands, and its level-4 water is in the shallow band of levels 3–4, which 23 § Graphical mode › Fluids itself calls "where a dwarf can wade": a pale, see-through wash at `ISO_WATER_ALPHA` 0.8 with the floor's pattern showing through. Deep water (5 to 7) is the dark blue.

In play, a flood in the halls rose to 4 and 5 over the hearth hall and the dining room: at zoom 1 the rooms read as a wet floor with glints, while four dwarves and a cat drowned in them in 300 ticks. The minimap, which draws by its own colours, shows the same rooms deep blue. A player cannot tell from the map which water kills.

- Reproduce: `npm run record -- --fixture played-halls --scene flood --center 21,17,26 --ticks 300 --every 3 --zoom 1 --size 640x400 --stills 10 --out out/flood.png`; the water levels round the hearth after 300 ticks are 4 to 6. The whole screen: add `--keep out/flood.deepholm` to that command, then `npm run screenshot -- out/flood.deepholm --screen --display graphics --window 1920x1080 --at 23,16 --z 26`.

## What to do

- In 23 § Graphical mode › Fluids, draw water from `FLUID_DEEP_LEVEL` up as deep water (its colour and opacity), so the band a dwarf can wade is the band below it (levels 1–3), and correct the sentence "levels 1–2, 3–4: where a dwarf can wade" to follow `FLUID_DEEP_LEVEL` and not repeat its number.
- Read `FLUID_DEEP_LEVEL` from `core/constants.ts` in the fluids layer; do not copy the 4.
- Glyph mode unchanged unless its colours make the same promise (check `water_3` on level 4 in 23's compositor step and say so in the commit).

## Tests

Unit: a level-4 water tile is drawn in the deep colour and opacity, a level-3 one in the shallow band's; fails today (both shallow). The `iso/fluids-brook` golden moves where its brook holds level-4 water; look at it.

## Decisions

- Deep water starts at `FLUID_DEEP_LEVEL` (read from `core/constants.ts` in `layers/fluids.ts`): levels 4 to 7 are `water_3` blended toward `water_7` by `ISO_DEEP_WATER_MIX`, from the first value at `FLUID_DEEP_LEVEL` to the second at 7, and their opacity runs from the 5–6 band's (0.85) to the 7's, so the first drowning level is already as opaque as the old level 5. The shallows (1–3) keep their bands' colours and opacities; level 3 is the 3–4 band's `water_2` at 0.8.
- Glyph mode unchanged: step 3 makes no wading promise in its text, but its `≈` in `water_2` covers 3 and 4 alike, so a glyph player cannot tell them either. Filed as `T-1111-glyph-drowning-water-band`.
