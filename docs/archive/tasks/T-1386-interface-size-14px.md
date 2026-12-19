# T-1386 — The interface is too large at 1920 × 1080 (owner)

**Closed:** 2026-12-19, in c9a7bf7e8.

**Source:** owner, 2026-12-17: "this is too zoomed in - starting world should mostly fit into the screen and text size should be much smaller. My screen is 1920x1080", then "generally, yes, UI elements are too large, make smaller" · **Size:** M · **Status:** open

## Why

The owner's screenshots (world map, then the fortress) show 24 px cells: about 80 columns across, the world map in its 80-column layout with about 40% of the world shown, the hint line wrapping, the minimap, gauge and camera bar large.

Cause: the owner's stored Interface size was a fixed 1.5. `Auto` at 1920 × 1080 gave 16 px cells (T-1222), and a fixed level stays while the large-text grid (52 × 26) fits. The Windows scale does not change it (cells are fitted in device px; the live site checked at 100%, 125%, 150%), nor T-1328 (at 24 px the grid is below its 100 × 40 large layout). Even 16 px was larger than the owner wants.

## Mock-ups

Page `reports/designs/2026-12-17-world-map-size.html` (not committed; copy in the notes folder), mock code on branch `t-owner-worldmap-mockups`. Rendered from the real game at a maximised window on a 1920 × 1080 screen.

- **Now**: 24 px cells, 80 columns.
- **A**, 16 px (today's Auto), 120 columns. Pro: crisp. Con: only a third smaller.
- **B**, 14 px, 137 columns, letters at 1.75×. Pro: about 40% smaller, easy to read. Con: strokes slightly uneven up close; a new level.
- **C**, 12 px, 160 columns, letters at 1.5×. Pro: half of now. Con: smallest; uneven strokes.
- **D**, 12 px cells with crisp 8 px letters. Pro: sharp. Con: tiny, widely spaced letters.

Pick (mine): B.

## Decision

Owner, 2026-12-19: **B**, 14 px cells and letters.

- `Auto` in graphics mode is the largest of `GRAPHICS_FINE_ZOOM` (0.875, 14 px) and the levels of 1 or more that leaves `GRAPHICS_AUTO_MIN_COLS` (128) × `AUTO_ZOOM_MIN_ROWS` (56) cells: 14 px at 1920 × 1080, 16 px at 2560 × 1440 (was 24), 24 px at 3840 × 2160; smaller windows keep 16 px. 0.875 is not one of `ZOOM_LEVELS` (glyph mode's steps and its least-grid step-down are unchanged); it is asked for by graphics Auto or chosen in Settings.
- Letters in a 14 px cell cover the cell (1.75×) with a pixel of air above and below; 12, 16, 24 and 32 px cells keep whole scales.
- The minimap keeps its on-screen size at any Interface size, below 1 as above (14 cells at 0.875).
- New world's large preview is a whole number of cells a region when the chosen size fits (a standard world a region a cell at 1920 × 1080). The world map already shows the whole standard world at 14 px (64 of 67+ rows), so the mock-ups' world-scaled-to-height painting is not needed.
- **Saved setting: migrate once.** A stored Interface size of 1.5 from before this change reads as `Auto` (the settings row has no `interfaceSizeReset` field); the flag is then stored with the settings, so a player who sets 1.5 again keeps it. A deliberate 1.5 is lost once; the owner's came unnoticed and was the whole complaint, so the reset is worth that. Other fixed sizes are kept.

## Progress

- Built: `render/constants.ts` (`GRAPHICS_FINE_ZOOM`, `GRAPHICS_AUTO_MIN_COLS`), `cellbuffer.ts` (`graphicsAutoZoom`, `computeViewport` takes 0.875), `atlas.ts` (`stretchedLetters`), `minimap.ts` (`minimapCols`), `ui/settings.ts` and `ui/constants.ts` (0.875 option, `interfaceSizeReset`), `world_gen.ts` (preview box).
- Spec: 23 § Canvas and cells, § Atlas, constants; 24 § The minimap and the level gauge, § Accessibility and comfort; `menus-and-world.md` § World generation, § World map, § Settings.
- Tests: `test/unit/ui/graphical/t-interface-14px.test.ts` (fails on master: Auto at 1920 × 1080, 14 px letters, the minimap at 0.875, the stored 1.5's reset, the front screens' whole world). Expectations changed: t1083 (Auto's new rule), t281 (0.875 in the Settings cycle), t1148 (minimap at 0.75 is 16 cells); owner-workshop-list-room, t1233, t1239, t1254 pin Interface size 1, the 16 px grid they were written for. Picture goldens `iso/gui-front-wide-gen`, `iso/gui-front-wide-map`, `iso/gui-workshop-over` re-recorded at 14 px (looked at).
- Shots, 1920 × 1080, graphics: `out/t-owner-worldmap-shots/before/*-nowAuto-full.png` (master, Auto, 16 px) and `*-now-full.png` (master, the owner's 1.5); `out/t-owner-worldmap-shots/after/*-nowAuto-full.png` (14 px); glyphs unchanged: `after/glyphsMap-nowAuto-full.png`.
