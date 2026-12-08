# T-991 — The painter draws icon marks from the atlas, and the activity and need icons exist

**Source:** [T-959's work file](../archive/tasks/T-959-gui-portraits-units.md) · **Size:** S · **Needs:** T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

Panels record `icon` marks (T-959's Units activity icons, T-958's status fields, T-966's labors and tools), but `GraphicalUiPainter` draws every icon as T-957's plinth with its cell's glyph: it has no sprite atlas, and `game.ts` builds none for the interface. T-959's activity icons name keys no art batch draws: `icon:activity/<caged|down|shut_in|idle|duty|other>` and `icon:need/<hunger|thirst|sleep|social|comfort|joy>` (`activityIcon` in `src/ui/panels/units.ts`); T-956 draws the labors (`icon:labor/<labor>`) but not these. `icon:job/<job type>` falls back to its labor's or a generic icon.

## What to do

- Give the GUI painter the sprite atlas (or the icons' frames) and draw an `icon` mark's sprite in its cell, hiding the cell's glyph when the key resolves to art, the plinth and glyph otherwise.
- Draw the activity and need icons (16 × 16) in the icons' art file.

## Tests

Unit: an icon mark with art draws its frame and hides its glyph; one without keeps the plinth and glyph. The `iso/gui-*` goldens move where icons now draw.
