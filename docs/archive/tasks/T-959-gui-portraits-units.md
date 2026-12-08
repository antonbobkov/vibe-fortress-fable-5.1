# T-959 — Graphics: portraits, and the Units, squads and population lists

**Closed:** 2026-12-08, in c2f95b56.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957, T-931 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

A dwarf should look the same in the list, the sheet and on the map ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- `ui/graphical/portraits.ts`: the 32 × 32 bust from `appearanceOf`, a soldier's helm, a species' portrait for the unnamed; drawn through `portrait` marks.
- The Units list (both tabs), a squad's member list, the Population panel and the immigrants' lines with a portrait, an activity icon and the mood coloured.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/graphical/portraits.ts` (new), `src/ui/panels/units.ts`, `units-all.ts`, `population.ts`, the squad list of `military.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: the same name gives the same portrait and the map sprite's appearance; the Units rows in graphics mode hold the glyph rows' words. Golden `gui-units-portraits`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **The cheap route (D-256): one-row rows.** The lists keep one row a dwarf, so a list row's portrait is one cell (16 px at the default cell), and the creature view's larger one (T-960) is 32 px or more. The bust is laid out on a 32-unit grid (`PORTRAIT_GRID`) and drawn at the size asked with every part at least a pixel, so the 16 px portrait is drawn, not shrunk; from 24 px up it has an iron rim. Ported from the T-920 mock's bust, with the art's 6 hair styles, 6 beards, 4 skins and 6 clothes.
- **The same looks as the map.** The bust's skin, clothes and hair are the colours `dwarfLayers(appearanceOf(name, species), child)` gives the map sprite's layers (`dwarfColors`), and its hair and beard styles are the same indices. A child is the adult bust without a beard, scaled 0.78 about its bottom centre. A helm is drawn when the dwarf's `Equipment.armor.head` holds an item, in its material's palette colour ("a soldier's helm": soldiers are who wear helms).
- **Other creatures.** A creature whose species is not the dwarf (the art's `creature:dwarf`), named or not, is its species' portrait: its map picture (`creature:<id>`, idle frame 0, facing 0, tinted as the atlas tints it), cropped to what it covers without its shadow, the top square of a tall picture and all of a wide one, fitted nearest-pixel; on a red ground for a hostile. A species with no picture registered (birds, fish and the rest until T-952) shows its glyph on the portrait's ground: the mark does not hide its cell then. `portraits.ts` imports both creature art modules so the pictures are there.
- **The look travels on the mark.** The `portrait` UiMark gained `look: PortraitLook` (`ui-marks.ts`, one field), computed by the panel that records it (`markPortrait(s, ctx, rect, id)`, graphics mode only), because the painter has no readers. `widgets.ts`'s portrait case now calls `drawPortrait`, and `hidesCells` hides a portrait's cell when it draws a picture; T-957's interim iron frame is gone. These two files were T-957's; the edits are the hook T-957 left for this task ("until the portraits (T-959) are drawn there").
- **Drawn when first shown, kept.** Portraits are not atlas pictures (23 said `portrait:<parts>`; 1,728 looks × helms × sizes would not fit a startup build): `drawPortrait` draws an opaque `ImageData` per look, size and theme once (an LRU of 512) and `putImageData`s it.
- **Units, Dwarves tab.** Row: mark, portrait (its cell holds the species glyph), blank, name: `nameCols` grows by `UNITS_PORTRAIT_COLS` (2), so names are shortened two cells sooner ("R. Thunderaxe"; the tooltip keeps the whole name). The activity icon and its blank (`UNITS_ICON_COLS`) come out of the activity's own cells, not the names', so an activity of 9 or more letters is cut ("Plant s»", whole in the table's tooltip). The icon is an `icon` mark: `icon:activity/<caged|down|shut_in|idle|duty|other>`, `icon:need/<need>`, `icon:labor/<labor>` or `icon:job/<job type>` (`activityIcon`); its cell holds a dim `∙`, which the painter shows on its plinth until icon marks are drawn from the atlas. The mood glyph is coloured in every tier: Fine and above in the good colour (white in glyph mode).
- **Units, All tab.** The portrait stands on the row's glyph cell: no cell moves, the lines are identical to glyph mode. No activity icons there (most rows are animals with no activity; the fact column stays as it is).
- **Military.** The leader and members lines write each name after its glyph and a no-break space in graphics mode (so the wrap keeps them together) and mark a portrait on each such glyph, in member order; the add, remove and leader lists put the portrait after the row's mark. The squads table itself is unchanged.
- **Population.** The panel lists no individuals, and nothing records which dwarves came in a wave, so its graphics layout is a wall of the fortress's dwarves' portraits under the count (Units order, one cell each, at most `POPULATION_PORTRAIT_ROWS` = 3 rows, each tooltip the name), the other lines moved down. The immigrants' log line is the log's (T-958, T-966): follow-up.
- **Import cost.** `portraits.ts` imports the humanoid and quadruped art (for the dwarf colours and the species pictures), and the painter imports it, so the app evaluates those modules at startup in glyph mode too (the humanoid module measures its frames at import, about 130 ms by T-951). Follow-up to move the dwarf look colours beside `appearanceOf`.
- **Tests.** `test/unit/ui/graphical/t959-portraits.test.ts`; picture golden `iso/gui-units-portraits` (the reference fortress's Units panel, soldiers in helms), and `iso/gui-units` moved (the default embark's Units panel now has portraits, icons and green moods).
