# Measurement: the sprite atlas's build by batch, and the graphical map's memory

**Tasks:** T-978 (the atlas's build time with every art batch in), T-1052 (the atlas's and the graphical map's memory) · **Date:** 2026-12-09 · **Commit measured:** `d87bbad8` (t970-graphics-tech) · **Kind:** [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, in Node and in headless Chromium on GitHub's runners · **Sources:** [T-978](../../docs/work/T-978-atlas-build-budget.md), [T-1052](../../docs/work/T-1052-iso-atlas-memory.md), [the frame budget's measurement](2026-12-08-graphics-frame-budget.md)

## The answer

- **The atlas builds within its 1.5 s.** In the release build (the test build as `vite build` makes it, served by `vite preview`), started in graphics mode in a fresh page, the atlas times its own cold build at 1,369, 1,313 and 1,287 ms in three pages: a median of 1.31 s, 0.19 s inside the budget. It draws 7,329 frames into 4 pages of 1024 px. In the dev server's page it takes 1.48 s cold and 1.00 s warm; in Node 2.04 s cold and 1.44 s warm.
- **The workshops are half of it:** 2,220 of the 7,329 frames, 529 ms of the 1,002 ms warm build in Chromium (866 of 1,441 ms in Node). Every other batch is under 105 ms. Nothing needs to move to first use or a worker yet; the workshops are where to start when it does.
- **The atlas holds 32.6 MB, within its 64 MB:** its four pages as bytes (16 MB, which the raster backend and the interface's icons read) and as canvases (16 MB, which the canvas backend blits from), and the tint cache's canvases, at most `SPRITE_TINT_CACHE` (512) of them, 0.6 MB.
- **The presentation is over its 100 MB on the reference fortress.** One canvas backend that drew the still view, the four turns, a level down and a new season kept 175 layer canvases, 79.0 MB; with its base and frame canvases (2.3 MB) and the atlas, that is 114 MB. On the played fixture the same run keeps 108 layers, 44.2 MB (79 MB with the atlas). The kept layers are capped by count (`CANVASES_KEPT`, 512), not by size: `T-NEW-iso-layer-canvas-bytes.md`.
- Chromium's `performance.memory` after both fixtures' cases: 132.6 MB of JS heap used of 202.2 MB. It holds the page's two loaded fortresses, the content and the atlas's page bytes, and not the canvases' backing stores, so it is no figure of the presentation alone.

## How it was measured

`gh workflow run measure.yml -f suite=graphics`, run 48275423642, on one runner:

- `test/perf/atlas_build.test.ts` (Node, new) and `test/perf/atlas-build.spec.ts` (Chromium, new), over `test/perf/atlas-build.ts`. The art modules are imported one at a time, each after the art modules it imports (read from their source), so each batch's sprites are the keys its own file registers. The whole atlas is built once cold (the first time the drawing code runs), then each batch alone, then the whole three times warm (the median reported). In the browser each build includes making the pages' canvases. Every build also draws the 111 glyph-fallback frames, about 6–13 ms, which a batch's figure includes (`greys` registers no sprite: its line is that cost alone).
- The release build's figure is the atlas's own `stats.ms`, read through the test hook's new `spriteAtlas()` after `?start=flat-test&display=graphics` reaches the fortress (`playwright.perf.config.ts` now also serves the test build on port 5177). It does not include making the page canvases, which the dev server's figures do.
- T-1052: `test/perf/graphics-frame-page.ts` counts the bytes held after T-968's cases (`test/perf/graphics-memory.ts`): every canvas and raster as width × height × 4: the atlas's page rasters and canvases, each case's backend's kept layer canvases, the composer's base and frame canvases and the tint cache's canvases and rasters, and one more backend that draws the still view and then each of four turns, a level down and a new season for ten frames. The caches are private; the measurement reads them through their field names and changes nothing.

## Figures

The atlas's build, ms (cold: the first whole build; the batches after it; warm: the median of three):

| | Release build, Chromium | Dev server, Chromium | Node |
|---|---|---|---|
| Whole, cold | 1,369 / 1,313 / 1,287 | 1,480 | 2,044 |
| Whole, warm | — | 1,002 | 1,441 |
| workshops (28 sprites, 2,220 frames) | | 529 | 866 |
| creatures-other (13, 423) | | 103 | 118 |
| creatures-quadruped (37, 879) | | 100 | 111 |
| items-goods (134, 247) | | 93 | 78 |
| creatures-base (7, 279) | | 91 | 46 |
| creatures-humanoid (44, 1,167) | | 68 | 85 |
| ui-icons (182, 293) | | 67 | 24 |
| tiles (93, 355) | | 54 | 72 |
| furniture (61, 469) | | 45 | 51 |
| gear-layers (45, 1,125) | | 45 | 37 |
| plants (47, 375) | | 40 | 36 |
| effects (44, 404) | | 32 | 28 |
| fluids (9, 223) | | 22 | 24 |
| items-gear (98, 223) | | 18 | 23 |
| plants-base, world, buildings-base, items-base, marks, greys | | 8–15 each | 6–13 each |

A batch's frames include the 111 glyph frames every build draws.

Memory, MB (Chromium, 1920 × 1080, zoom 3):

| | Reference fortress | Played fixture |
|---|---|---|
| Atlas pages, bytes + canvases | 16.0 + 16.0 | 16.0 + 16.0 |
| Largest case's backend | 35.9 (73 layers 33.0, base 1.4, frame 0.9, 512 tinted 0.6) | 25.4 (65 layers 22.7, 310 tinted 0.4) |
| One backend through every case | 81.9 (175 layers 79.0, base 1.4, frame 0.9, 512 tinted 0.6) | 47.1 (108 layers 44.2) |
| Atlas and that backend | 114 | 79 |

The frames themselves on this run (reference fortress, still): 8.9 ms = build 2.8 + draw 6.1, slower than the frame budget's measurement on its run (5.8 ms); the runners vary, and the T-968 figures stand until T-1051 measures again.

## What follows

- `T-NEW-iso-layer-canvas-bytes.md`: cap the kept layer canvases by bytes so the presentation stays within 100 MB.
- The atlas: nothing now. With 0.19 s of margin, the next large art batch should take the work file's first remedy (the workshops' working loops and back facings drawn on first use) or a worker.
