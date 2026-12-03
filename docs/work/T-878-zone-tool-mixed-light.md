# T-878 — The zone tool shows a farm rectangle over lit and dark tiles as green, then it is refused whole

**Source:** [T-875](../archive/tasks/T-875-cave-strip-zone-rejected.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

The zone tool marks a tile green when it qualifies (`ZonesPanel.tileOk`, src/ui/panels/zones.ts, through `buildings.zoneTileQualifies`) and submits only those tiles (D-071). But a farm plot must also be all lit or all dark (14 § Zones, 07 § Farm plots), a rule of the whole set: a rectangle dragged across the edge of daylight in a dug chamber (light spreads `LIGHT_SPREAD` tiles into rock from open ground on the level) shows every tile green, and the command is refused whole with "those tiles do not qualify". The player is not told which tiles, or why. The three-year script met the same refusal (T-875).

## What to do

- Decide how the tool keeps a farm plot to one light: for example, keep the tiles that share the light of the drag's first tile and dim the others, or show the refusal as "a farm plot must be all lit or all dark" (a new `reject` reason or string). Record the choice in ui-screens/panels.md (Zones) and 14 § Zones.
- A UI test of a rectangle over both lights.
