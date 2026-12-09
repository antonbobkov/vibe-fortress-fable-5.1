# T-1050 — Graphics: Help's Legend explains the open-air view and the raider's marks

**Source:** [T-1038's work file](../archive/tasks/T-1038-gui-legend-map-pictures.md) (its Why names these; its What to do did not) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

T-1038 gave Help › Legend the map's pictures in graphics mode: the terrain and fluid rows, a Cut section, and under Overlays the designation tints, the zone tint, the ghost's two colours and the hostile ring. Three things its Why lists still have no row:

- **The open-air view down through levels.** Above the surface, or over a dug shaft, the graphical map shows the ground below through the open air (the parity audit's "Above the surface"). Nothing in the Legend says that what shows there lies on a lower level.
- **The raider's marks.** A raider wears a red ring round its hostile ring and a name tag over it (24 § Graphical interface › The alert moment). The Legend's hostile ring row does not tell a raider from any other hostile.
- **The blink in pictures.** The three designation-blink lines keep their words but show one still diamond. Reduced motion has nothing to show here, but a player reading the Legend does not see what the blink looks like.

## What to do

- In graphics mode, add under Overlays a row for the raider's double ring (`icon:legend/ring` in `danger` beside the hostile ring), and a row "the tag over a raider names it" with the hostiles' icon.
- Add a Terrain row in graphics mode only: "ground seen through open air, on a lower level", with the picture of a grass floor dimmed as the terrain layer dims a level below the view.
- Keep glyph mode's Legend as it is.
- `ui-screens/panels.md` § Help: name the new rows.

## Tests

Unit: the graphics Legend has the three rows with their pictures; glyph mode's rows are unchanged. Picture golden `iso/gui-help-legend` moves.

## Done

In graphics mode Terrain ends with "ground seen through open air, on a lower level" and the grass floor's picture, undimmed: 23 › The cut draws a level below at its own colours (no fog), so the picture is the map's. Overlays adds "a raider: a red ring round its hostile ring" (the ring in `hostile`, the `danger` ring beside it) and "the tag over a raider names it" (`icon:status/hostiles`); the blink lines show the bare tile's diamond (`gray`) beside the tint for the blink and the pulse colour (`DESIGNATION_PULSE_FACTOR`) for the pulse. Glyph mode unchanged. Found: Help's page mark covers the last line's end (`T-NEW-help-page-mark-cuts-last-line.md`). Unit `t1010-two-cell-pictures` (T-1050 block); golden `iso/gui-help-legend`.
