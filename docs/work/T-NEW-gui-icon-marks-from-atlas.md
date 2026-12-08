# T-NEW — The graphical painter draws icon marks from the sprite atlas

**Source:** [T-961's work file](T-961-gui-workshop-stockpile.md) · **Size:** S · **Needs:** T-957 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

The building, depot, stockpile and workshop panels (T-961) record `icon` marks keyed `item:<id>`, `item-cat:<path>`, `building:<id>`, `creature:<id>` and `icon:ui/lock`, over a cell holding the content row's glyph. The painter (`ui/graphical/widgets.ts`, `drawPlinth`) draws every icon mark as a plinth with the cell's glyph on it: no task draws the atlas's frame there, so T-948's and T-949's item art, T-946's workshops and T-950's creatures never reach the interface ([graphical-mode.md](../01-architecture/graphical-mode.md) § `UiMark`: "an icon is a sprite of the atlas").

## What to do

- `app/game.ts` hands the `GraphicalUiPainter` the sprite atlas the map painter uses (or builds it once beside it).
- `ui/graphical/painter.ts`, `widgets.ts`: an `icon` mark resolves its key through the atlas's chain and draws the frame scaled into its cell rect on the plinth, hiding the cell's glyph; a key that resolves to the glyph fallback keeps today's plinth and glyph.
- T-956 (or this task, if T-956 has closed) adds `icon:ui/lock`, the lock over a recipe that cannot be made.

## Tests

Unit: an icon mark whose key has art draws the frame's pixels in its cell and not the glyph; one without art draws the glyph as now. The picture goldens that hold icons move (`gui-workshop`, `gui-stockpile`), predicted. Every file under `test/golden/render/` byte-identical.

## Gates

lint, typecheck, docs:check, strings:check; `npx vitest run test/unit/ui test/golden`. No sweep.
