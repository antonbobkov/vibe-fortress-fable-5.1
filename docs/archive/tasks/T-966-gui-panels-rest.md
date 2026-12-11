# T-966 — Graphics: the remaining sidebar panels, the trade session and the labor manager

**Closed:** 2026-12-08, in dd3a08b0.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

Every panel must be complete in graphics mode before the parity audit ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- Icons and layouts for Designate, Build, Zones, Jobs, Labors, Orders, Stocks, Military (but its squad list), Animals, Civilizations, Mood, Log, Overlays, Calendar and Debug; the trade session's two columns with item icons and merchants' portraits; the labor manager's grid with labor and skill icons.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: the files of those panels and of `src/ui/screens/{trade_session,labor_manager}.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each panel records its marks and keeps its actions. Goldens `gui-build`, `gui-labors`, `gui-trade`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **The cell route (D-256), one rule for every panel.** A sidebar panel draws its rows from `rect.col + 1`, so `rect.col` is blank in both modes. In graphics mode that cell holds the row's picture: an `icon` mark (an interface icon, `icon:<group>/<id>`, over a blank; or a content row's picture, its glyph in its colour under the mark as T-961's `drawIcon` writes it) or a one-cell `portrait`. Nothing else of the layout moves, so the words, the keys and the click regions are the glyph layout's. Where a row has a blank of its own (a two-column menu's gap, the jobs table's blank before the priority, the `▶ ` of the Civilizations rows and the trade session, the indent of a skill or a gear line), the picture goes there. The helpers are a new file, `src/ui/panels/gfx.ts` (`cellIcon`, `cellPortrait`, `rowMark`, `scrollMark`, `listIcons`, `panelIcon`), each a no-op in glyph mode.
- **Per panel** (24 › Graphical layouts lists them): Designate and Zones tool and zone type icons; Build a building's picture per row and a category's first building per caption; Jobs a labor's icon, else `icon:job/<type>` for build, craft and deconstruct, else none (`jobIcon`); Labors the labor's icon in place of the three-letter head (the name stays the head's tooltip) and a portrait before each name; Orders and Add order a recipe's first output (`recipeIcon`), the standing orders' boxes levers; Stocks a category's, a type's or a stack's picture (`stockIcon`); Military the alert's icon, a squad's weapon by its class's skill icon (`weaponIcon`; the military's own for `any`), the gear, station, patrol and barracks lines' pictures; Animals the species; Civilizations the merchants' species and each request's item; Mood the hall spirit's icon, a portrait per dwarf, a scrollbar mark; Log each entry a card as the log strip draws its lines (T-958's `markCard`), the chosen entry a selected row instead (a card over inverted cells would hide the selection); Overlays the overlay's icon and its box a lever; Calendar the weather's icon. Lists drawn by hand record `row` marks (chosen, marked) and `wrappedList` records its scrollbar.
- **Debug** gains nothing: its lines have no picture to stand for and there is no `icon:panel/debug`; its buttons and rules already draw as plates and iron.
- **One-cell boxes stay glyphs.** A `toggle` mark over the Labors grid's one-cell `■`/`□` drew a sliver of a lever that read as a column of lines; the grid's boxes and the labor manager's tinted `■`/`∙` stay glyphs on the stone. A three-cell `[■]` is a lever.
- **The trade session**: each good a `row` mark over its two lines, selected at the cursor and `marked` while any of it is in the offer (the tick says "in the offer"); its item's picture in the blank after `▶`; on the blank row 2, the caravan's merchants' one-cell portraits over their column (entities with `C.Merchant`, the session's `merchantId` first, a blank between, as many as the column holds) and the trader's over ours, each named in its tooltip. No new reader: `C.Merchant` is read through `readers.entities`.
- **The labor manager**: the labor's icon heads its column and the name is written down from the next row (one letter shorter in a short window; whole in the tooltip as before); a portrait in column 2 between the mark and the name; the row of the cursor a selected `row` and a marked dwarf's `marked`; the info line's first cell the icon of the labor's skill the dwarf is best at (`skillIcon`); a scrollbar mark. No `panel` mark over the whole screen: its frame would run through the title row's close button and the info line's icon.
- **T-1011 is closed here.** `TabSpec.icon` (graphics mode: the tab takes two cells more, the icon in the first; the tab mark carries `icon`), `drawTab` draws its icon in its first cell; the sidebar's title row has its panel's `icon:panel/<id>` in the blank cell before the title (one line in `fortress.ts`'s `drawSidebar`, after the title's label); Designate, Overlays and Zones as above; the creature view's skill rows put `icon:skill/<id>` in the first cell of their indent (`CreatureGraphics.skill`, `look-dwarf.ts`). No panel passes a tab icon yet: the Units and Help tabs are other tasks' files.
- **T-987 is not done here.** Its level pips, body outline and paper doll each need a new mark kind (or a `bar` extension) in T-957's `ui/ui-marks.ts` and `ui/graphical/widgets.ts`, and a tinted `body:` picture: it stays open as it is.

## Shared files touched

- `src/ui/screens/fortress.ts`: one import and one line in `drawSidebar` (the panel's icon before its title).
- `src/ui/widgets/tabs.ts` (`TabSpec.icon`), `src/ui/graphical/widgets.ts` (`drawTab` draws its icon).
- `src/ui/panels/look-dwarf.ts` (`CreatureGraphics.barLine` takes an optional icon; `skill` passes it).
- `src/ui/panels/orders.ts`'s shared `wrappedList`: its scrollbar is a mark in graphics mode (the Workshop panel's list too).
- `test/unit/ui/graphical/t960-creature-view.test.ts`: its gear-strip test reads the icons that are not a skill's (`icon:skill/…`), which the skill rows now carry.

## Goldens

New: `iso/gui-build`, `iso/gui-labors`, `iso/gui-trade`. Moved, by the panel's icon before the sidebar's title: `iso/gui-alert` (Threats), `iso/gui-units`, `iso/gui-units-portraits` (Units), `iso/gui-stockpile` (Zones, and the zone type's icon before the open zone's rule); `iso/gui-dwarf` (Look) also by the skill icons; `iso/gui-workshop` by its recipe list's scrollbar, now a groove and thumb. Every file under `test/golden/render/` is byte-identical.

## Gates run

lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/unit/ui test/golden` (264 files, 1811 tests); every file under `test/golden/render/` byte-identical. CI on the branch, run 48187473779: checks, e2e (51 passed) and unit shards 1 to 4 green. Screenshots of every panel, the trade session and the labor manager in graphics mode were looked at.
