# T-1038 — Graphics: Help's Legend shows the map's pictures

**Closed:** 2026-12-08, in 0a5afa7a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 2 · **Size:** M · **Needs:** — · **Status:** open

Presentation only.

## Why

Help › Legend is how a player learns what the map's marks mean. In graphics mode only its creature, item and building rows show their pictures (`ui-screens/panels.md` § Help); the Terrain and Fluids sections and the Overlays lines still list glyphs (`▓` rough wall, `<` stairs up, `~` water levels 1–2, `^` fire), none of which the graphical map draws (screenshot `04`). The pictures a graphics player most needs explained have no row at all: the cut's dark plane and its hatching by material class (stone, soil, sand, clay, ore, gem…; 23 § Graphical mode › The cut), the undiscovered block, the open-air view down through levels, the designation tints and their blink, the zone tints, the ghost's green and red, the hostile ring and the raider's tag. A graphics player who reads the Legend learns the glyph mode's alphabet instead.

## What to do

- In graphics mode the Legend's Terrain rows show the terrain layer's own pictures instead of the glyph (`tile:wall/<finish>`, `tile:floor/…`, `tile:ramp/…`, `tile:stair/up|down|updown`, `tile:fortification/rough`, `tile:boulder/rough`, trees and shrubs by their `plant:` pictures), drawn as icon marks in the cell where the glyph stands; the words stay.
- Add, in graphics mode only, a **Cut** section after Terrain: stone (the base `tile:cut/section`), then one row per class of `CUT_PATTERNS` in `art/tiles.ts` (soil, sand, clay, ore, gem, obsidian, ice, glass, ward stone, wood, metal), each picture tinted as the terrain layer tints it, then "undiscovered" with its block. Words from string keys.
- Fluids rows: water and magma by depth band, ice and fire as the fluids layer draws them (`fluid:` / `fx:` keys as `art/fluids.ts` names them).
- Overlays lines: each designation kind's tint as the overlays layer lays it, the zone tint, the ghost ok and blocked, and the hostile ring, each as a small diamond picture before its words.
- Glyph mode's Legend is unchanged, byte for byte.
- `ui-screens/panels.md` § Help: the sentence on graphics mode names the new rows and the Cut section.

## Files

`src/ui/panels/help.ts` (the Legend's rows), `src/ui/strings.ts` (the new section's and rows' words), the icon marks it records; tests under `test/unit/ui/`.

## Spec

`04-implementation/ui-screens/panels.md` § Help; `02-systems/24-ui-and-input.md` § Graphical interface › Graphical layouts (one bullet for Help).

## Tests

Unit: in graphics mode the Legend records an icon mark for every Terrain and Fluids row and one per cut class, and its words are the glyph Legend's plus the Cut section's; in glyph mode the Legend's cells are unchanged (an existing Help text test passes as it is). A picture golden of Help › Legend in graphics mode (`iso/gui-help-legend`), new.

## Gates

lint, typecheck, strings:check, docs:check, the unit tests and the new golden. Glyph goldens and world hashes unchanged; no sweep.

## Done

In graphics mode the Legend's Terrain and Fluids rows show the terrain and fluids layers' pictures over their glyphs (icon marks may name an animation), a Cut section follows Terrain (stone, each class of the cut's patterns, undiscovered rock), and Overlays shows each overlay's icon and, after the blink lines, the designation tints by tool, the zone tint, the two ghosts and the hostile ring (two new tinted icons, `icon:legend/tint` and `icon:legend/ring`). Glyph mode unchanged. Unit `t1038-help-legend-pictures`, golden `iso/gui-help-legend`. The open-air view and the raider's marks left to `T-1050.md`. Gates: lint, typecheck, content:check, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (2305 tests); CI run 48246034742 green, e2e: 55 passed; world hashes unchanged.
