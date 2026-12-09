# T-967 — Graphics mode: picture goldens of every layer, the e2e suite and the screenshot tool

**Source:** [T-928's work file](../archive/tasks/T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-936, T-937, T-938, T-939, T-940, T-941, T-942, T-944 · **Status:** open

Phase 5. Runs when the map layers have merged; parallel with the art and interface tasks.

## Why

Each layer task added its own golden; this task covers the whole: the graphical mode as a player meets it, and the tools to look at it.

## What to do

- Goldens at the four turns and two zooms of three scenes (the surface, the halls, a raid) on the played and reference fixtures, every layer drawn.
- E2E in graphics mode (`?display=graphics`), each saving its screenshot: `graphics-boot`, `graphics-designate` (from T-936), `graphics-build-and-stockpile`, `graphics-panels`, `graphics-quick-save-load` (the world hash equal before and after, and equal to the same steps played in glyph mode), `graphics-switch` (switching mid-game keeps the centre, the level, the panel and the hash).
- `npm run screenshot -- --display graphics` through the raster backend, and the gate report's screenshots in both modes (`testing-strategy.md` § E2E harness).

## Files

Owns: `test/golden/iso/` (new scenes), `test/e2e/graphics-*.spec.ts`, `scripts/screenshot.mjs`, `src/app/screenshot.ts`'s graphics path, `docs/process/testing-strategy.md` (§ Golden tests and § E2E harness list the new files).

## Spec

Edit `testing-strategy.md` § Golden tests and § E2E harness for the graphics goldens and specs.

## Tests

As above.

## Gates

lint, typecheck, docs:check; the goldens and the e2e specs above; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **Scenes, fixtures and views.** Six picture goldens, each at turns 0 to 3 and zooms 1 and 2 (eight views), every layer drawn (the renderer's full layer set, Reduced motion, no marks), `ticks: 0`:
  - `iso-surface` (played) and `iso-halls` (played, `digHalls`) keep their file, size and centre and gain the six views they lacked; their two old views' hashes are unchanged. Extending them, rather than adding `-played` copies, keeps one golden per scene and fixture.
  - `iso-surface-reference`: the reference fixture round its wagon (51, 86, z 27), 640 × 400.
  - `iso-halls-reference`: the reference fixture's dug level, its farm rooms under the surface (52, 62, z 26), 640 × 400. `digHalls` on the reference fixture was tried and dropped: there it cuts into sand with standing water. The reference fixture has no hall; its four 6 × 4 farm rooms and the river channel through z 26 are what a player sees there. T-990 (a fixture with dug halls) can repoint both halls goldens.
  - `iso-raid` and `iso-raid-reference`: a new direct setup, `raid` (`raidAtWagon` in `iso-harness.ts`): a Gloam raid of six arrives as the threats system has one arrive (`arriveParty`, purpose `raid`, the `18` stream), and its members stand on the free surface floor nearest a point four east and five north of the wagon, so they wear the raider's rings among the dwarves, the stock and, on the played fixture, its own bandits. No ticks are played after it, so the goldens move with the pictures, not with combat.
- **Water in `iso-halls`.** The played fixture has water at the hall's level, which `digHalls` does not clear; the hall shows it, as it did before this task. T-990 drops `digHalls`.
- **E2E specs.** `graphics-designate`, `graphics-marks`, `graphics-panels` and `display-mode` were there; the new ones are `graphics-boot`, `graphics-build-and-stockpile`, `graphics-quick-save-load` and `graphics-switch`, with their shared steps in `test/e2e/graphics-helpers.ts`. The new specs run on `flat-test` with the default embark (`&embark=default`, the Balanced preset: dwarves, the wagon, five pine logs), so the pictures have a fortress in them and the hash comparisons a world that moves. `graphics-build-and-stockpile` plays on `flat-test` rather than a generated world (the glyph spec's 40 s of world generation buy nothing for the picture): the workshop is refused over the wagon (no rock face on `flat-test`), and the clock is stepped through the hook until the wall stands, not run at 4× in real time. Each tile is reached through `isoView().screenOf` and checked with `tileAt` before it is clicked or dragged, and the sites are chosen on the left of the picture, clear of the sidebar and the minimap.
- **`graphics-quick-save-load`** turns the camera before the save: the load opens at turn 0 on the saved centre and level. The same 40 ticks in glyph mode (a second page load) reach the saved hash.
- **`graphics-switch`** reads the map rect's cells from the holes (the furthest hole across and down), and checks the glyph camera's top left plus half the rect is the graphics centre. The turn is not carried across a switch (23 says the level, the centre, the panel, the tool and the selection stay), so it is not asserted.
- **`npm run screenshot -- --display graphics`.** The map picture is `isoMapPicture` (`src/app/screenshot.ts`): the iso renderer's list through `RasterBackend`, pixel for pixel the picture goldens' (a unit test compares it with `drawView`). `--turn`, `--zoom` (default 2) and `--size` in pixels (default 960 × 600). With `--screen`, the whole game is drawn in graphics mode on a new `src/app/raster-canvas.ts`, which adds `globalAlpha` and the rectangular clip to the tests' raster canvas, so the map painter's own canvas backend, the minimap and the interface draw as in the browser; `--crop` works in cells at the game's 16 px. The tests' copy (`test/unit/ui/graphical/raster-canvas.ts`) was left alone so the `gui-*` goldens stay byte-identical; sharing one canvas is the follow-up `T-NEW-raster-canvas-shared`.
- **Screenshots in both modes.** testing-strategy.md § E2E harness: of a gate report's three screenshots, at least one in each display mode. CI's e2e artifact now carries `reports/screenshots/` (ci.yml), so the screenshots of a run can be looked at.
- `scripts/strings-check.mjs` lists the three new developer error messages (screenshot.ts, raster-canvas.ts) with the screenshot script's others.

## What the screenshots show

Looked at: the PNGs of the six scene goldens (`out/golden-iso/`), and the screenshots the e2e specs saved on CI runs 48188282940, 48191181734 and 48195340507 (the e2e artifact's `reports/screenshots/`).

- The scenes read as the spec says: the surface with its workshops, stock, trees, shrubs and dwarves at every turn; the reference fixture's dense stock of barrels and its river; the raiders by the wagon each on a red raider ring round a hostile ring; the halls in their cut with hatched rock, smoothed walls, stairs, the glass floor and the corridor; the reference's farm rooms dark in the cut beside the river channel.
- No designation, zone or other overlay is drawn on the graphical map: `render/iso/layers/overlays.ts` is still the empty stub that T-944 fills. `graphics-designate`'s screenshot shows the cursor but not the 4 × 4 dig box it designated (the designations are in the world; the spec asserts them), and `graphics-build-and-stockpile`'s stockpile is not tinted. T-944 will move the scene goldens where the fixtures have zones and designations.
- One level down on `flat-test` the view is all `undiscovered` black (as 23 says), so the new specs look a level up instead, over the surface: `graphics-boot` shows the wagon with the seven dwarves and their animals round it from the air, `graphics-switch` the ground below with the cursor and the hover outline, and its glyph side the same tile in the middle of the glyph map with the log panel open.
- `graphics-build-and-stockpile` ends at zoom 1 on the carpenter's workshop under its scaffold, a dwarf at work in it, and the pine wall standing beside it; the first two tries chose ground under the level gauge and then found none in the picture's top left at zoom 3, so the spec zooms out first and checks each tile's pixel lies on the map's hole.
- After a quick-load, in both modes, the Look panel that the first click opened stays open with nothing under its title (`quick-save-load.png`, `graphics-quick-save-load.png`): follow-up `T-NEW-look-panel-after-load`.

## Gates (run)

lint, typecheck, content:check, strings:check, interface:check, docs:check; `npx vitest run test/golden/iso/iso-goldens.test.ts test/unit/t967-screenshot-graphics.test.ts test/unit/t514-screenshots.test.ts`; nothing under `test/golden/render/` or `test/golden/world-hashes.json` changed and nothing under `src/core`, `src/systems` or `src/content` touched (no sweep); CI run 48195340507 on the branch: checks and the four unit shards green, e2e: 55 passed.
