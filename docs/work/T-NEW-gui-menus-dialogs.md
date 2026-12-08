# T-NEW — Graphics: the menus, Settings, Load, Legends and the dialogs

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-NEW-gui-painter-theme · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The screens outside the map are the first a player sees ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface)).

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
