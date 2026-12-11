# T-994 — Graphics: icon marks drawn from the sprite atlas

**Closed:** 2026-12-08, in 06cbd8f3.

**Source:** [T-958's work file](T-958-gui-status-log-feed.md) · **Size:** S · **Needs:** T-956 · **Status:** open

Phase 4, after the icons' art.

## Why

The status bar, the log cards, the feed and the hover line record `icon` marks with their sprite keys (`icon:status/…`, `icon:log/<kind>`, `creature:<id>`, `tile:<kind>/<finish>`; 24 § Graphical interface › The status bar, the log and notifications). The graphical UI painter still draws every icon mark as a dark plinth with its cell's glyph over it (`ui/graphical/widgets.ts`, `drawPlinth`), so none of those pictures shows until the painter draws the mark's sprite.

## What to do

- `ui/graphical/painter.ts` and `widgets.ts`: an `icon` mark draws its sprite from the sprite atlas (23 › The sprite atlas, the key's fallback chain), fitted to its cell, and hides its cell's glyph; a key with no art and no chain keeps today's plinth and glyph.
- The painter gets the atlas the map painter builds (`app/game.ts`), not a second one.

## Files

Owns: `src/ui/graphical/{painter,widgets}.ts`, the atlas hand-over in `src/app/game.ts`.

## Spec

24 › Marks: "Icon: a sprite of the atlas" already says it; edit only if the fitting needs a rule.

## Tests

Unit: an icon mark with a key that has art draws its sprite's pixels in its cell and not the glyph; one with no art draws the plinth and glyph. Goldens `iso/gui-fortress` and `iso/gui-units` move (named in the commit).

## Gates

lint, typecheck, docs:check; the unit test and the two goldens; every file under `test/golden/render/` byte-identical; CI on the branch. Presentation only, no sweep.
