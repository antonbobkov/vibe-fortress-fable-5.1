# T-1111 — The glyph map draws drowning water like water a dwarf can wade

**Closed:** 2026-12-10, in c1cedb5d.

**Source:** T-1104 ([work file](T-1104-iso-drowning-water-looks-wadeable.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1104 made the graphical map draw water from `FLUID_DEEP_LEVEL` (4, where 04 drowns a creature and 22 closes the tile) as deep water. The glyph compositor (23 § Compositor, step 3) still draws water by the ramp's bands: `≈` for 3–7, its `fg` `water_2` for levels 3 and 4 alike, `water_3` only from 5. So a level-3 tile a dwarf wades and a level-4 tile it drowns in are the same cell. Its text makes no "wade" promise, so T-1104 left it unchanged (every glyph golden byte-identical), but a glyph player cannot tell the water that kills either.

## What to do

- In 23 step 3, draw water from `FLUID_DEEP_LEVEL` in the deep band's `fg` (`water_3`, and `blue` `bg` at 7 as now), so levels 1–3 are the wading bands; read the level from `core/constants.ts`.
- The minimap already draws by depth; check that its colours agree.

## Tests

Unit: a level-4 water cell's `fg` is `water_3`, a level-3 one's `water_2`. The render goldens that hold level-4 water (`m3-fluids` if it does) move; look at them.

## Decisions

- Colour only, no new glyph: water from `FLUID_DEEP_LEVEL` takes the deep band's `fg` at least (`waterBand` in `render/environment.ts`, reading the level from `core/constants.ts`), so level 4 is `water_3` like 5–6 and level 7 keeps `water_7` on `blue`. Level 3 alone keeps `water_2`; `~`/`≈` stay by level (1–2, 3–7), so the glyph still says "high water" from 3 and the colour says "drowns" from 4, the same split the graphical map (T-1104) and the minimap draw. A distinct glyph for drowning water was weighed and left out: `≈` already marks 3–7, and the active-tile shimmer swaps between the two water glyphs.
- Magma keeps its four bands (`levelBand`): 04 does not drown a creature in magma by level.
- The minimap already split its water colours at 4 (`water_2` below, `water_3` from it); it now reads `FLUID_DEEP_LEVEL` in place of the literal, and 24 § The minimap says so.
- Spec: 23 § Compositor step 3, 04 § Player-facing behavior, `glyphs-and-colors.md` § Fluid ramps, `algorithms/compositor.md` `fluidOver`, 24 § The minimap.
- Golden: `render/m3-fluids` moves in two cells (the level-4 tile at animation phases 0 and 1: `#2880e0` to `#1848a8`); the overlay view shows the digit and is unchanged. Every other glyph golden and the world hashes are byte-identical.
