# T-1222 — At 1920 × 1080 the side panel takes 45% of the screen and is mostly empty

**Closed:** 2026-12-15, in 41177e50.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 7) · **Size:** M · **Needs:** mock-ups, then a look decision (owner) · **Status:** open

## Why

In graphics mode at 1920 × 1080 every panel opens 850 px wide (x 1060–1910), and the map shrinks to the left 55%, with the camera bar, gauge and minimap moved in over it. Most panels fill a few rows at the top: Designate 11 rows (`out/playtest-12-shots/g01-dig-menu.png`, `g40-wagon-sleepers-z4.png`), Military 7 (`g47-military.png`), the Animals Wild tab 1 (`g49-wild-tab.png`), the Stocks list half (`g44-stocks-s.png`), a tile's Look a line. The map is what the player is working on (a box to drag, a place to build), and it loses half its width to dark panel.

## What to do

Mock-ups at 1920 × 1080 of three panels (Designate, Build, a workshop), then the owner picks:

- **A.** A narrower panel in graphics mode (for example 30 columns), the map keeping the rest.
- **B.** The panel sized to its content, up to today's width, over the map (the map not shrunk), with the map's widgets kept clear of it.
- **C.** Keep it.

## Spec

24 § Layout (the sidebar's width) and `docs/01-architecture/graphical-mode.md` (the panel in graphics mode).

## Tests

UI layout tests at 1920 × 1080 for the pick.

## Options

Mock-ups 2026-12-14 (branch `t-pt12-look`): `reports/designs/2026-12-14-playtest-12-looks.html` § 2, pictures `out/t-pt12-look-mockups/panel-*.png`. Play-test 12's `pt12a-d5` save played on to day 7 at noon on master, the whole screen drawn by the game at 1920 × 1080 in graphics mode with Designate (`d`), Build (`b`) and the carpenter's workshop (a click on it) open; `src/render/cellbuffer.ts`'s `computeLayout` patched as Vite loads it, C and D by the Interface size setting (mock-up code on branch `t-pt12-look-mockups`).

Why it is so wide: at 1920 × 1080 graphics mode's Auto Interface size is 1.5 (24 px cells, the 80 × 45 grid of the 1280 × 800 layout, 23 § Canvas and cells), and the sidebar is `SIDEBAR_COLS` = 36 of those 80 columns: 864 px.

| | What changes | Cost |
|---|---|---|
| Now | 36 of 80 columns (45%); Designate fills 12 rows, Build 8 | — |
| A | The panel 30 columns (720 px, 38%) in graphics mode | panels are laid out for 36 columns: Designate's right column and the workshop's keys are cut (`»`); each panel's graphics layout would have to reflow (M–L) and the gain is 6 columns |
| B | The panel as tall as its content, under the stock bar, laid over the map, which keeps the whole width; a panel as tall as the view (a workshop, the Build list) is laid out as now, the map's widgets left of it | `computeLayout` and the iso view's rect; each panel reports its rows (the world map already does); the minimap and camera bar step left only when a panel reaches them (M) |
| C | Auto Interface size picks 1 at 1920 × 1080 (16 px cells, a 120 × 67 grid): the panel 576 px (30%), every text and widget at 16 px | `graphicsAutoZoom`'s rule (S); spec 23's sentence on the grid growing with the window; the text is as large as glyph mode's at 1280 × 800 |
| D | C and B | both |

**Recommendation: D, C first.** C is a one-rule change that gives the map 70% of the width on every panel at once and shows the whole recipe list in a workshop; B then gives short panels (Designate, Military, the Wild tab, Look) back the rest of the map. A costs a reflow of every panel for little.

## Decision

2026-12-15 (orchestrator, a play-test finding): **D, in two steps.** First C: Auto Interface size picks 1 at 1920 × 1080, with spec 23 updated. Then B: short panels sized to their content and laid over the full-width map. Land C first and check it in a screenshot before starting B.

## Progress

2026-12-15 (branch `t-pt12-looks-build`): **step C landed.** `graphicsAutoZoom` is the glyph rule's (`autoZoom`: the largest level leaving 100 × 56 cells), so Auto picks 1 at 1920 × 1080 (120 × 67 cells of 16 px, the sidebar 576 px, 30%) and 1.5 at 2560 × 1440. Spec 23 § Canvas and cells, `graphical-mode.md` (a switch's fit), `tooling.md` (`--crop`'s cell size). Checked in a 1920 × 1080 screenshot: `out/t-pt12-looks-build-shots/panel-dig-before.png` / `panel-dig-after.png`, `panel-workshop-before.png` / `panel-workshop-after.png`.

CI run 49519232331 green (e2e 64 passed).

2026-12-15 (branch `t-panel-overlay`): **step B landed.** In graphics mode a panel whose rows (title included) fit in `GUI_PANEL_OVER_SHARE` (0.75) of the map view's rows under the stock bar is laid over the full-width map under the bar, as tall as its rows plus a blank row for its frame; a band of keys kept at its foot under 3 or more blank rows moves up to a blank row under the rest. Taller panels (a workshop, a category's Build list) stand beside the map as before. A panel's rows are measured from what it draws (`ui/graphical/panel-over.ts`), so no panel's code changed; the frame is composed again when they change. The panel covers the map (hover, clicks, the wheel); the raid banner, tags and feed cards keep left of it; the minimap, gauge and camera bar step left only when it reaches the row above them; the keyboard cursor, Look's follow and a click's reveal keep clear of it. Glyph mode is unchanged. Spec 23 (Layout, Camera), 24 (§ Fortress screen layout, Panels, Rules, the minimap, Tuning constants), `graphical-mode.md`, `compositor.md`, `panels.md`. Screenshots at 1920 × 1080, before and after: `out/t-panel-overlay-shots/{dig,build,buildlist,military,wild,look,stocks,workshop,none}-{before,after}.png`.

CI run 49548801573 green (e2e 64 passed). T-1222 closed.
