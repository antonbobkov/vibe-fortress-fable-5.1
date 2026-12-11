# T-963 — Graphics: the minimap and the level gauge

**Closed:** 2026-12-08, in 59fe29a7.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957, T-936 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The mock's minimap and z slider, as conveniences over keys that already exist ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The minimap of the view's level (discovered tiles by material colour, the view's frame, hostiles red, dwarves by state) and the level gauge over the map view's right edge; a click centres or steps the level; the Settings row `Minimap`.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/graphical/minimap.ts` (new), its Settings row and strings.

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: a click on the minimap centres on the tile under it; the gauge steps the level; the setting hides both. Golden `gui-minimap`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made while building it)

- **Where.** Both boxes sit together at the map view's bottom right, the gauge to the minimap's left and as tall, a cell of map round them: not the mock's gauge at the top right, which the raid banner (T-962) takes across the top of the map, and the feed's cards take the top left. A small map view gets a narrower minimap (`GUI_MINIMAP_COLS` 12 down to `GUI_MINIMAP_MIN_COLS` 6); smaller, neither. The feed, tooltips, dialogs and the tutorial draw over them.
- **Two passes.** `Minimap.draw` (called by the fortress screen) writes the frames, the ▲ ▼ buttons, the two numbers and the tooltips as cells with `panel` and `button` marks, and leaves the picture's and the track's cells map holes; `Minimap.paint` (called by `game.ts` right after the map painter, before the UI painter) draws the picture, the frame, the dots and the track into those holes in pixels. No new `UiMark` kind, so `ui-marks.ts` and the GUI painter stay untouched; what the UI draws over the holes still covers them. `graphical-mode.md` § The cell buffer's map hole says so.
- **The picture.** North up, not turned with the camera; the view's frame is the camera's four screen corners on the floor of the view's level (`IsoCamera.groundAt`), so a turned view shows as a turned diamond. An open tile looks down as far as the graphical map's cut (`ISO_LEVELS_BELOW`), one dim step, so a view above the surface still shows the ground. A building shows in its material's colour a little lighter; a third of the tiles a shade darker by a hash, so grass is not one flat green. Redrawn when the level changes and at most every `GUI_MINIMAP_REFRESH_MS` (500 ms); the frame and the dots every frame.
- **Dots.** Dwarves by the scene's own rank and state (`SceneLayers.rankOf`, `stateKey`), so the colours are the map's; hostiles that are not hidden and stand on a discovered tile or are spotted, red in a black rim, over the dwarves. Only creatures whose tile the picture shows (on the level, or below it through open air).
- **Gauge.** ▲ is up a level (`>`), ▼ down (`<`); the track steps one level toward a click above or below the marker, never jumps (no key jumps either). The surface is `columnSurfaceZ` at the view's centre, written `☼31` under the level, with a green tick on the track.
- **Presses.** Any press on either box is theirs (a right press does not open Look under it); only a left press acts.
- **Words.** The tooltips go to the status row (`box: false`), not a box over the picture: the minimap's names the level, the frame, the counts of dwarves and hostiles shown and the click; the gauge's names both levels and the keys as bound now.
- **Setting.** `minimap` in the settings store, default on; the Settings row `Minimap` after `Graphics zoom`, graphics mode only, so glyph mode's Settings screen is unchanged.

## Spec text (for the merge)

Written directly: 24 › The minimap and the level gauge (where, the picture, the gauge, clicks, words) and the four constants in 24 › Tuning constants; `ui-keymap-and-screens.md` § Settings (the `Minimap` row) and § Mouse (the click); `menus-and-world.md` § Settings; `graphical-mode.md` (module map, the hole seam).

## Gates run

lint, typecheck, content:check, strings:check, interface:check, docs:check; locally test/golden/iso, test/unit/ui/graphical, t936, t929 and the settings tests; CI ci.yml run 48145369104 on 463005e0: four unit shards green, e2e: 51 passed. Golden iso/gui-settings moved (the Minimap row), iso/gui-minimap new; no glyph golden moved.
