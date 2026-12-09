# Measurement: the graphical map's frame budget

**Task:** T-968, with T-1035 and the two follow-ups of T-1025 and T-1026 (the moving pass over every tile, a dense chunk's rebuild) · **Date:** 2026-12-08 · **Commits measured:** base `147c957e` (t1025-iso-caching with master merged in), change `69f6731e` (t968-iso-frame-budget; an earlier run on `4e8c42e3`, which differs by one fill of the map rect, is quoted where it differs) · **Kind:** the frame of [`performance-budget.md`](../../docs/01-architecture/performance-budget.md) § Rendering budget, built in Node and built and drawn in Chromium, on GitHub's runners · **Source:** [the T-968 work file](../../docs/work/T-968-iso-frame-budget.md)

## The answer

- **The still frame fits.** On the reference fortress at 1920 × 1080 and zoom 3 (the `Auto` zoom there), a frame takes 5.8 ms in Chromium (build 2.0 + draw 3.7) against the 8 ms budget (3 + 5). The base took 17.2 ms (build 5.0 + draw 12.1).
- **A frame with one item hauled a tile every frame is at the budget:** 8.2 ms (build 4.2 + draw 4.0; 6.8 ms = 3.3 + 3.5 on the earlier run), against 26.3 ms on the base. Building the item's chunk again costs 1.3–2.2 ms in Chromium and 1.2–1.7 ms in Node between the two runs, against the 2 ms budget for one chunk.
- **The frames after a view change do not fit.** After a turn the first frame takes 86.7 ms and the next three 22–42 ms. After a level down the first three take 10–23 ms. After a new season (every layer marked dirty, as after a light step) most of the first ten take 8–13 ms. Follow-ups: `T-NEW-iso-new-view-frames.md`, with the hauled-item frame's margin.
- **The atlas builds in 1.04 s** in Chromium on the reference fortress's run (0.94 s on the played fixture's), within its 1.5 s. Its memory was not measured: `T-NEW-iso-atlas-memory.md`.

## How it was measured

`gh workflow run measure.yml -f suite=graphics` (new) runs two files on one runner:

- `test/perf/graphics_frame.test.ts`: the frame's draw list built in Node.
- `test/perf/graphics-frame.spec.ts`: the list built and drawn by the canvas backend in headless Chromium. It uses the Vite dev server and `playwright.perf.config.ts`, onto a 1920 × 1080 canvas. Each draw is timed up to a one-pixel read of the canvas, which waits for the drawing to finish.

The method is `test/perf/graphics-frame.ts`'s. Each case builds 60 frames from one renderer, the clock a 60 Hz frame further each time, and takes the median of the last 40 (min–max in brackets).

- `still`: nothing changes between frames.
- `moved`: one item moves between two tiles every frame. It is the first loose item in the 7 × 7 square round the centre, row by row: (45, 74) → (46, 74) on the reference fortress.
- `turn`, `level down`, `season`: the ten frames after a quarter turn, after a level down, and after a `SeasonChanged`, each frame timed on its own.

Views: the reference fortress at (48, 77, 27), and the played fixture at its wagon (45, 93, 27).

Runs: base 48240355135 (branch `t968-iso-frame-budget-base`: `147c957e` plus the measurement files only), change 48245890829 (and 48242460042 on `4e8c42e3`). Chromium on GitHub's runners draws with no GPU, so its draw times are a slow machine's.

The browser run also draws each case's lists a second time, with a backend that blits every layer's own canvas, scaled, and redraws every changed layer whole: that is the backend as it was. It then compares the two canvases pixel by pixel. They match: 0 pixels differ in the 30 frames compared.

## Figures

Reference fortress (Chromium: frame = build + draw, ms):

| Case | Base | Change |
|---|---|---|
| Still | 17.2 (16.3–19.8) = 5.0 + 12.1 | 5.8 (4.9–6.9) = 2.0 + 3.7 |
| One item moved a tile each frame | 26.3 (24.1–49.3) = 7.2 + 18.8 | 8.2 (7.2–11.0) = 4.2 + 4.0 |
| After a turn, frames 1–4 | 125.1, 43.5, 62.3, 35.8 | 86.7, 34.4, 42.4, 21.6 |
| After a level down, frames 1–4 | 36.9, 18.0, 17.8, 13.2 | 22.9, 9.8, 11.4, 8.0 |
| After a new season, frames 1–6 | 92.1, 51.8, 52.1, 138.4, 36.9, 20.8 | 9.8, 10.1, 12.8, 10.2, 11.3, 10.1 |

The earlier run on `4e8c42e3`: still 5.3 = 2.0 + 3.4, one item moved 6.8 = 3.3 + 3.5.

Reference fortress (Node, the build alone, ms): still 7.28 → 3.19; one item moved 9.88 → 4.41; the first frame after a turn 73.7 → 52.2, after a level down 18.3 → 23.0, after a new season 42.7 → 5.8 (then 11.7, 10.8, 10.3: eight layers or 1,500 ops built a frame).

Played fixture (Chromium): still 10.3 → 2.8 ms; one item moved 14.0 → 5.0 ms.

## What changed, by cost

1. **The moving pass asks each layer only where it can draw.** Each layer names its tiles once a frame: the creatures and a worn light's glow, the effects and the stains, the items left to the moving pass, the ground while the weather shows. Buildings mark theirs as the static pass builds the chunk. Before, every layer was asked on all 2,656 tiles the cut shows. The still frame's build in Node fell from about 7.3 to 4.0 ms.
2. **The canvas backend draws the frame at zoom 1 and blits it once.** The background and the static layers below the first moving pictures form a base, kept from frame to frame and patched where a layer changes. The rest is drawn each frame at zoom 1, and the map rect is filled before the one blit. Every op lies at whole world px, so the pixels are the ones scaled drawing gives (compared above). The static layers' draw fell from 9.0 to 1.2 ms. Of the 162 layers, 55 draw anything.
3. **A kept layer canvas is patched in place.** When a new version has the same bounds, only the box of the ops between the common start and end is cleared and drawn again. One hauled item no longer redraws its chunk's canvas.
4. **Smaller build costs.** A chunk's flat layer keeps its version when its ops come out alike. Each sprite's frame lookups are kept per sprite. A charge on a face is read from the scene's index, no longer through a tile's items lookup.
5. **T-1035: rebuilds are spread over frames.** Layers that have an older layer of their place to stand in are built nearest the centre first: at most `ISO_LAYER_REDRAWS_PER_FRAME` (8) a frame, and past the first no more than `ISO_LAYER_BUILD_OPS_PER_FRAME` (1,500) ops. The others draw the older layer meanwhile. A new season's first frame fell from 92.1 to 9.8 ms. A layer with no older layer is built at once: after a turn or a level change, every layer in view.

## What is left

- **Frames after a view change** (`T-NEW-iso-new-view-frames.md`):
  - A turn or a level change builds every layer in view in one frame: 47 ms in Node.
  - The canvas backend then draws the layers past its eight redraws op by op for three more frames.
  - After a light step or a season, most of ten frames take 8–13 ms.
  - The hauled-item frame sits at the budget (6.8 and 8.2 ms on two runs): the chunk's rebuild and the moving pass leave no margin.
- **The atlas's memory** (`T-NEW-iso-atlas-memory.md`): its pages and the tint cache, and the presentation's 100 MB in graphics mode, are still unmeasured.
