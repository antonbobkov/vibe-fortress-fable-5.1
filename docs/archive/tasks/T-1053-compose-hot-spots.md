# T-1053 — The compositor's hot spots: the surface variety per tile

**Closed:** 2026-12-09, in 6d9472c3.

**Source:** [the compositor timing](../../../reports/audits/2026-12-09-compose-timing.md) (T-974) · **Size:** M · **Needs:** — · **Status:** open

## Why

performance-budget.md § Rendering budget gives a full redraw of up to 160 × 60 cells 4 ms, the canvas draw included. `test/perf/compose_timing.test.ts` measured the compose alone at 8.17 ms (median) on GitHub's runners, on the played fortress at its wagon. The profile puts about 35% of the compose in the surface variety (23 § Compositor step 2: `render/surface.ts`'s `mix`, `patch` and `grass` over `core/noise.ts`'s value noise), which hashes noise for every outdoor floor cell of every frame although a tile's ground look changes only when the tile does. The cell rules (`composeMapCell`, `floorCell`, `terrainCell`, `tunnelOver`) take about 28% and the scene's per-cell questions (`variant`, `overlays`, `terrainInto`, `itemsIn`) about 13%.

## What to do

- Keep the surface variety's result per tile (its glyph and colours before light and overlays), built on first use and dropped for the tiles the render-dirty marks name (a tile's kind, material, plant or designation changed) and on a season change; the composed cells stay byte-identical.
- Profile again with `COMPOSE_PROFILE` and take the next largest of `tunnelOver` (asked for every cell) and the scene's `variant`.
- Record the new median in performance-budget.md § Rendering budget; if the compose is still over 4 ms once the surface is cached, say by how much and why in the report, and propose the spec edit if the budget is the wrong number for a compose alone.

## Tests

Every render golden byte-identical; a unit test that a tile whose kind changes is composed afresh (the cache dropped by its mark); `compose_timing.test.ts` on GitHub (`measure.yml -f suite=timing`) before and after.
