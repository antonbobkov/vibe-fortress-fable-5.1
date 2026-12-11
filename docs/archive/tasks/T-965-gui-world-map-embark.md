# T-965 — Graphics: the world map and the embark screen

**Closed:** 2026-12-08, in a8ed4f40.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957, T-931 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

Choosing a site is the start of every game ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The world map's regions as biome tile pictures (`world:<biome>`, drawn in this task in `render/sprites/art/world.ts`), rivers and civilizations' homes as icons, the cursor as a brass frame, the region panel and filter as panels; the embark screen's tabs, rows and bars with item and creature icons.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/screens/{world_map,world_gen,embark,embark_lists,embark_loadouts,embark-testing}.ts`, `src/render/world-map.ts`'s graphics path, `src/render/sprites/art/world.ts` (new).

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: each biome has its picture; a rejected region by the filter is darkened as in glyph mode. Goldens `gui-world-map`, `gui-embark`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (at closing)

- **The map is a hole the screen paints.** In graphics mode the world map's rectangle and the world generation preview's are map holes (`WorldMapView.holes`), as the fortress map's and the minimap's are; the screen keeps what each cell shows (`WorldPictureFrame`) and the app has it paint them (`ScreenPictures.paintPictures`, called in `app/game.ts` after the screen draws and before the UI painter) through `render/world-map.ts`'s `WorldMapPicture`, from the map painter's sprite atlas. Not icon marks: a mark has one picture and takes one cell colour, and a region needs its ground, its river's halves, its lake and its home or ruin, dimmed together, and a brass cursor frame no mark draws. The hook in `game.ts` is three lines and a helper; `ui/screen.ts` is untouched (`hasPictures` checks for the method).
- **Art** (`render/sprites/art/world.ts`, 37 keys, 16 × 16, `tint: 'none'`, one frame): `world:<biome>` for the 16 biomes, every pixel opaque so regions join; `world:river/<brook|river|major>/<n|e|s|w>`, half a river 2, 4 or 6 px wide from the middle to an edge, so a region draws its inflow and outflow edges and neighbours meet; `world:river` (a whole one, for the legend), `world:lake`; `world:home/<civ>` for the four civilizations and `world:ruin`, standing, bevelled and outlined. Ground is mirrored for every other region by a hash of its id. A lake shows where the region has one or its river ends in one (`outflow` null); the region panel's Water row already says so.
- **Order** keeps glyph mode's precedence over the ground: a home over a ruin, a ruin over a river; the biome always shows under them.
- **Dim**: a rejected region's picture is `palette.dim(c, 1)` pixel by pixel, as its glyph's colours are. **Cursor**: a steady brass frame (black rim, `gui_brass`, a `gui_lantern` inner edge); it hides nothing, so it does not blink as the glyph cursor does.
- **Caching**: each region's composed picture at the cell size (an LRU of 2048) and the whole rectangle's picture, rebuilt only when what a cell shows changes (the view, the filter, a ruin, the cell size); the cursor is drawn over it each frame.
- **Panels**: the world map's side panel records a `panel` mark from the rule column to the right edge, its foot under the screen's, so its frame is the rule and the right edge and its title the first line (the region's name; Filter; Legend). The filter's `[x]` boxes are `toggle` marks and its biome glyphs `world:` icons; the legend's glyphs are icons. The loadouts panel is a `panel` mark with its selected row on brass.
- **Embark**: a `row` mark on each list row (selected where glyph mode inverts it), a one-cell portrait of each party dwarf in the blank after its `▶` (its appearance hashed from its name, `creature: 0` since it is not an entity yet), `icon:skill/<id>` on each skill row, and each catalog and Items line's picture (`creature:<species>`, else `item:<item>` over its glyph in its material's colour, which tints a grey picture and shows when there is none); the Supplies groups are `tab` marks. Glyph mode records none of these and writes the same cells.
- **24 is unchanged**: its sentence on the world map and the embark screen holds; the detail is in `ui-screens/menus-and-world.md` § World generation and § World map and `ui-screens/embark.md`, so the phase 4 tasks editing 24 do not collide. 23 › The sprite atlas lists `world:<id>`; `graphical-mode.md` names the hole the screens leave and `world.ts`.
- **Not done**: the world pictures keep their own colours under the colorblind palette (only `grass_green` has a colorblind colour among the biomes' rows): T-1019.

## Gates (at closing)

lint, typecheck, content:check, strings:check, interface:check, docs:check clean; the T-965 unit tests (10) and the affected world map, embark and render tests locally (93 files, 551 tests); goldens iso/gui-world-map, gui-embark, gui-embark-supplies new, every file under `test/golden/render/` and every other iso golden unchanged; CI run 48158935720 on bbbd5580: npm test 4 shards green (5,993 tests), e2e: 51 passed. Presentation only: nothing under `src/core`, `src/systems` or `src/content` changed, so no sweep.
