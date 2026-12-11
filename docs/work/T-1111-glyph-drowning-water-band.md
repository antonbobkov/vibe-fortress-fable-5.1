# T-1111 — The glyph map draws drowning water like water a dwarf can wade

**Source:** T-1104 ([work file](../archive/tasks/T-1104-iso-drowning-water-looks-wadeable.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1104 made the graphical map draw water from `FLUID_DEEP_LEVEL` (4, where 04 drowns a creature and 22 closes the tile) as deep water. The glyph compositor (23 § Compositor, step 3) still draws water by the ramp's bands: `≈` for 3–7, its `fg` `water_2` for levels 3 and 4 alike, `water_3` only from 5. So a level-3 tile a dwarf wades and a level-4 tile it drowns in are the same cell. Its text makes no "wade" promise, so T-1104 left it unchanged (every glyph golden byte-identical), but a glyph player cannot tell the water that kills either.

## What to do

- In 23 step 3, draw water from `FLUID_DEEP_LEVEL` in the deep band's `fg` (`water_3`, and `blue` `bg` at 7 as now), so levels 1–3 are the wading bands; read the level from `core/constants.ts`.
- The minimap already draws by depth; check that its colours agree.

## Tests

Unit: a level-4 water cell's `fg` is `water_3`, a level-3 one's `water_2`. The render goldens that hold level-4 water (`m3-fluids` if it does) move; look at them.
