# T-964 — Graphics: the menus, Settings, Load, Legends and the dialogs

**Closed:** 2026-12-08, in bd480966.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The screens outside the map are the first a player sees ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The main menu, the game menu, Settings (with Keybindings), Load (its thumbnails stay the glyph thumbnails), Legends and the legend screen, Help, the confirmation and text dialogs as panels with buttons, rows and key caps.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/screens/{main_menu,game_menu,settings,load,legend,confirm,text_input}.ts`, `src/ui/panels/help.ts`.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each screen's rows and buttons record their marks; every action is reachable by its key. Goldens `gui-main-menu`, `gui-load`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **Marks, not new cells, wherever the glyph layout already reads well.** The main menu, the game menu, Load, Legends, the confirmation and text dialogs, the tutorial's box and Help keep the glyph layout's cells exactly; they record marks only (a test draws each in both modes and compares the cells). The marks are recorded in both modes, as the widgets' are (the glyph renderer ignores them). Only Settings' values are laid out differently, behind `surface.mode === 'graphics'`.
- **Panels.** The main menu's panel runs from the title's row (the title on its plate) to a blank row under the last entry, centred, as wide as the subtitle or the widest entry leaves a blank cell inside the frame; the game menu's the same from its title's row, round the save message. Settings' panel starts at the second column and row, the title on its top edge, and ends a row under its footer and a cell past its widest line (the zoom hint); the Keybindings editor's ends over its list, its footer and message under it on the dark stone. Load's and Legends' run from the second column and row to the screen's last row, so their buttons sit on the bottom edge (the plates are drawn over the frame): their contents keep every row they had, where a bottom edge above the buttons would have cost the last row of a long save list. The confirmation's box, the text dialog's (titled by its prompt) and the tutorial's (titled by its step) are panels over the boxes they fill; their edge cells are already blank or box glyphs, which the panel's frame replaces.
- **Rows.** Each menu entry (the `menu` widget already), setting, key binding drawn, save and finished fortress is a `row` mark over the cells its click takes, `selected` for the cursor's. Headings stay text.
- **Settings' values** in graphics mode keep their text (`[on]`, `[Graphics]`): the tests that read Settings in graphics mode (T-929, T-936, T-963) pass as they are. An on-or-off setting gets a `toggle` lever on the blank cells at `LEVER_COL` (a cell after `[off]`), any other value a `button` plate over its `[value]` cells; the value is written in the value colour with `keys: false` (`label` read a short `[on]` as a key and drew it as a key cap). The row's click and keys are unchanged. A first try that wrote `[■] on` and ` Graphics ` broke those three tests and was dropped. The footer's `[d] Reset to defaults` and `[Esc] Back` are `button` marks over the cells `captionButtons` makes clickable (`markCaptionButtons`, in `settings.ts`, its only user).
- **Help.** A Keys row's keys are `keycap` marks over its first line, one for a digit range or the arrows (as `keysLabel` joins them), one per key otherwise (`keySpans`); the Legend tab's creature, item and building rows carry their sprite key (`HelpRow.sprite`, `creature:`/`item:`/`building:<id>`) and draw an `icon` mark over the glyph cell, so a row shows the picture the map shows (its glyph on a plinth while it has no art). Terrain, fluid and overlay rows stay glyphs: the tile pictures are blocks, not one-cell pictures. The sidebar's own panel mark (fortress.ts) is T-973's.
- **No new string**, constant or shared-file hook: `fortress.ts`, `game.ts` and `strings.ts` are untouched. `ui/tutorial.ts` (not in the owned list) gets two marks in its `draw`, as T-973 asks.
- **T-973** is done here for the confirmation dialog, the game menu, the tutorial's box and Settings (panel and rows); its sidebar panel (`fortress.ts`), the `marked` rows of Units and the squads and the world-generation box (T-965's file) remain, so T-973 stays open with those.

## Spec text (written)

24 › Graphical interface › Menus and dialogs (new, before Keyboard parity); `ui-screens/menus-and-world.md` § Settings (the values in graphics mode); `ui-screens/panels.md` § Help (key caps and the legend's pictures).

## Gates (run)

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden` (263 files, 1821 tests); every file under `test/golden/render/` byte-identical, nothing under `src/core`, `src/systems` or `src/content` touched (no sweep); CI run 48161576970 on the branch, every job green, e2e: 51 passed. Screenshots of every screen in graphics mode, before and after, were looked at.
