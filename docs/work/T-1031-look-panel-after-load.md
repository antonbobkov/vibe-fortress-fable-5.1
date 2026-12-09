# T-1031 — The Look panel stays open and empty after a quick-load

**Source:** [T-967's work file](../archive/tasks/T-967-iso-goldens-e2e.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

In `quick-save-load` and `graphics-quick-save-load` the first click on the map opens the Look panel on a tile (`Tile (x, y, z)` with what is there). After `F5`, `F9` and `y`, the sidebar still shows the Look panel, titled `Look`, with nothing under the title: the tile it looked at is gone with the old world and the panel is not closed or pointed at the same tile again. It happens in both display modes (the screenshots `quick-save-load.png` and `graphics-quick-save-load.png` of CI run 48188282940 show it), so it is the panel's, not the graphical mode's.

## What to do

- Decide by 24 § Input model and `ui-screens/panels.md` what a load does to an open panel that points into the world (close it, as a new world shows nothing selected, or show the same tile again), write it into the spec, and make Look do it.
- Extend `quick-save-load` with the check.

## Files

Owns: the Look panel's file under `src/ui/panels/`, the load path in `src/app/game.ts` where it resets the fortress screen, `test/e2e/quick-save-load.spec.ts`.

## Gates

lint, typecheck, docs:check, strings:check; the Look panel's unit tests; CI on the branch (`e2e: N passed`); every file under `test/golden/render/` byte-identical.

## Done

A load closes Look and centres on the saved centre (24 § State); `Game.enterLoaded`; unit `t1031-look-after-load`, e2e `quick-save-load` checks the panel. Workshop, Building and Depot left to `T-NEW-subject-panels-after-load.md`. Gates: lint, typecheck, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (only `iso/gui-units` and `iso/gui-units-portraits` moved; `test/golden/render` byte-identical); CI run 48234303088 green, e2e: 55 passed.
