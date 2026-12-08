# T-991 — The painter draws icon marks from the atlas, and the activity and need icons exist

**Closed:** 2026-12-08, in 06cbd8f3.

**Source:** [T-959's work file](T-959-gui-portraits-units.md) · **Size:** S · **Needs:** T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

Panels record `icon` marks (T-959's Units activity icons, T-958's status fields, T-966's labors and tools), but `GraphicalUiPainter` draws every icon as T-957's plinth with its cell's glyph: it has no sprite atlas, and `game.ts` builds none for the interface. T-959's activity icons name keys no art batch draws: `icon:activity/<caged|down|shut_in|idle|duty|other>` and `icon:need/<hunger|thirst|sleep|social|comfort|joy>` (`activityIcon` in `src/ui/panels/units.ts`); T-956 draws the labors (`icon:labor/<labor>`) but not these. `icon:job/<job type>` falls back to its labor's or a generic icon.

## What to do

- Give the GUI painter the sprite atlas (or the icons' frames) and draw an `icon` mark's sprite in its cell, hiding the cell's glyph when the key resolves to art, the plinth and glyph otherwise.
- Draw the activity and need icons (16 × 16) in the icons' art file.

## Tests

Unit: an icon mark with art draws its frame and hides its glyph; one without keeps the plinth and glyph. The `iso/gui-*` goldens move where icons now draw.

## Also from T-961


**Source:** [T-961's work file](T-961-gui-workshop-stockpile.md) · **Size:** S · **Needs:** T-957 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

The building, depot, stockpile and workshop panels (T-961) record `icon` marks keyed `item:<id>`, `item-cat:<path>`, `building:<id>`, `creature:<id>` and `icon:ui/lock`, over a cell holding the content row's glyph. The painter (`ui/graphical/widgets.ts`, `drawPlinth`) draws every icon mark as a plinth with the cell's glyph on it: no task draws the atlas's frame there, so T-948's and T-949's item art, T-946's workshops and T-950's creatures never reach the interface ([graphical-mode.md](../../01-architecture/graphical-mode.md) § `UiMark`: "an icon is a sprite of the atlas").

## What to do

- `app/game.ts` hands the `GraphicalUiPainter` the sprite atlas the map painter uses (or builds it once beside it).
- `ui/graphical/painter.ts`, `widgets.ts`: an `icon` mark resolves its key through the atlas's chain and draws the frame scaled into its cell rect on the plinth, hiding the cell's glyph; a key that resolves to the glyph fallback keeps today's plinth and glyph.
- T-956 (or this task, if T-956 has closed) adds `icon:ui/lock`, the lock over a recipe that cannot be made.

## Tests

Unit: an icon mark whose key has art draws the frame's pixels in its cell and not the glyph; one without art draws the glyph as now. The picture goldens that hold icons move (`gui-workshop`, `gui-stockpile`), predicted. Every file under `test/golden/render/` byte-identical.

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`. No sweep.
