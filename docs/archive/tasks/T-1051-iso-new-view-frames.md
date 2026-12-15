# T-1051 — The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item

**Closed:** 2026-12-14, in 52f71a2d.

**Source:** [the frame budget's measurement](../../../reports/audits/2026-12-08-graphics-frame-budget.md) (T-968) · **Size:** M · **Needs:** T-968 · **Status:** open

## Why

The graphical map's still frame and a frame with an item hauled now keep within 8 ms on the reference fortress. The frames after the view changes do not. Measured in Chromium on GitHub's runners at 1920 × 1080 and zoom 3:

- **After a quarter turn:** 86.7 ms for the first frame, then 22–42 ms for three more. A turn has no older layer of its places to stand in, so every layer in view is built in the first frame (47 ms of building in Node). The canvas backend then draws the layers past its `ISO_LAYER_REDRAWS_PER_FRAME` op by op, for three frames.
- **After a level down:** 22.9, 9.8 and 11.4 ms for the first three frames.
- **After a new season or a light step:** most of ten frames take 8–13 ms. Eight layers, or 1,500 ops past the first, are built a frame, and their canvases drawn.
- **One item hauled a tile every frame:** 6.8 and 8.2 ms on two runs. The rebuild of the item's surface chunk (1.3–2.2 ms) and the moving pass's loop over the cut's tiles and its redraws leave no margin.

## What to do

- Let a turn and a level change spread their builds too. One way: draw the last frame's picture, scaled and placed for the new view, or the old turn's layers, until enough new layers are built. Another: build the next turn's layers for the chunks nearest the centre ahead of time, in frames with time to spare. Choose by what the player sees in the first frames, and record the choice in 23 › Performance.
- Measure the cost of a layer's canvas draw and of its build, and set `ISO_LAYER_REDRAWS_PER_FRAME` and `ISO_LAYER_BUILD_OPS_PER_FRAME` so that a light step's frames keep within 8 ms on the reference fortress.
- Give the hauled-item frame a margin: build again only the tiles whose items changed (13's signal names chunks), or a smaller part of the chunk; trim the moving pass's per-tile loop and its redraws.
- Measure with `measure.yml -f suite=graphics`: the turn, level-down, season and moved cases of `test/perf/graphics-frame.ts`.

## Files

`src/render/iso/renderer.ts`, `src/render/iso/layer-cache.ts`, `src/render/iso/backend-canvas.ts`, `src/render/iso/backend-composite.ts`, `src/render/constants.ts`; 23 › Performance and Tuning constants; performance-budget.md § Rendering budget.

## Gates

lint, typecheck, docs:check; the iso unit tests; every iso and render golden byte-identical; the `graphics` suite on GitHub, its pixel comparison at 0.

## Decision (orchestrator, 2026-12-14)

The graphics frame budgets are judged on a runner-normalised figure, not raw ms, because GitHub's runners differ in speed by about 25 % and a frame is about twice the still frame of its own run. Normalised frame = frame ms × (4.0 / the same run's still-frame ms), what the frame would take on a runner whose still frame is 4.0 ms. The budget stays 8 ms on that figure, on two runs. (Recorded in performance-budget.md § Rendering budget and 23 § Graphical mode › Performance.) A run of frames after a change (a turn, a level change, a new season) is judged by every frame of it.

## Decision (orchestrator, 2026-12-14, second)

1. **The turn.** After a quarter turn, frames 38 and 40 (readying the held-back view's base, up to `ISO_READY_LAYERS_PER_FRAME` = 32 layers a frame) run 14 and 25–29 ms normalised. Spread that readying by time, as the held frames already are, so no frame after a turn goes over 8 ms normalised; the turn may show about 0.1 s later. The pixels of each shown frame must not change (0 pixels differ against the reference backend). Unit tests for the time-spread readying.
2. **One-off frames.** A frame over 8 ms normalised fails only if it recurs in the same case on both runs. A one-off frame that a trace shows is garbage collection is noted, not failed; but if a trace shows a repeatable allocation burst behind it (such as the new season's frames 23, 29 and 59), cut the allocation where that is cheap. The rule goes in performance-budget.md § Rendering budget and in the measurement's verdict logic.

Measured on two runs; T-1051 closes when every case meets the rule on both.

## Progress (2026-12-09, branch t1051-iso-render)

Left open: the frames are much shorter but not all within 8 ms ([the measurement](../../../reports/audits/2026-12-09-graphics-view-change-frames.md)). Done:

- **Turns and level changes.** The game's map holds the view it last drew while the new view's layers are built, and shows the new view once they are all built. On the reference fortress in Chromium that takes 26 frames after a turn and 22 after a level down. The first frame after a turn takes 21 ms, down from 95 ms.
- **Budgets.** `ISO_LAYER_REDRAWS_PER_FRAME` is now 4 and `ISO_LAYER_BUILD_OPS_PER_FRAME` 500. A new season's frames take 6.7–11 ms, down from 9.5–21 ms.
- **Items.** A chunk where only items changed is built again from its old layer. A hauled item's frame takes 8.3 ms, down from 9.3 ms.
- **The canvas backend.** It draws every changed layer's canvas in the frame the layer is listed, and finishes the canvases of layers built for a held view. The composer repaints only the box a patched layer changed.

Left to do:

- In Chromium, drawing a built layer's canvas costs about as much as building it. The frames that build the largest layers take 18–26 ms while a turn's view is held. Spread or cheapen those draws: split the canvases into smaller pieces, or draw them off the main thread.
- When the held view gives way, the composer repaints the whole frame. Repaint it in bands over a few frames, or build the next turn's layers ahead of time.
- The still frame takes 7.3 ms, leaving less than 1 ms of margin for a hauled item. Trim the moving pass.

## Progress (2026-12-10, branch t1051-render-frames)

Still open: on the reference fortress the frames after a view change are shorter but many still take more than 8 ms ([the measurement](../../../reports/audits/2026-12-10-graphics-held-frames-and-layer-bytes.md)). Done:

- **Held views.** A layer is built a tile at a time, 300 ops a frame, a large one over several frames. The canvas backend draws a held view's layers into their canvases 300 ops a frame, and the view stays held until they are drawn. The held frames after a turn take 5.5–13.0 ms, down from 6.7–23.5 ms. The turn shows from frame 47 instead of 27.
- **The moving pass** visits only the tiles each moving layer names, not every tile in view.
- **The composer** draws every layer into its base. It draws again only the boxes of buried moving pictures, and of the moving pictures that changed since the last frame. The still frame takes 6.0 ms, down from 6.8 ms, and a hauled item's frame 7.5 ms.

Left to do:

- Every frame on the reference fortress spends about 2 ms on the moving pass and 3 ms on the compose before it builds anything. Water and creatures change some picture in most frames. Every few frames the changed pictures cover more than a quarter of the frame, and the frame is drawn whole. Draw animated water into its own layer, or redraw only the changed pictures in more frames.
- The frame that shows a held turn takes about 20 ms: it makes about 100 tinted frames and draws every new layer into the base. Make the tinted frames ahead, while the view is held, and spread the base's drawing.
- A turn now shows after about 0.8 s on the reference fortress. Build the next turn's layers ahead of time in frames with time to spare.

## Progress (2026-12-10, branch t1051-frames)

Still open: on the reference fortress one or two frames of a run still take 8–9.5 ms ([the measurement](../../../reports/audits/2026-12-10-graphics-view-change-ahead.md)). Done:

- **Held frames** draw the list last drawn, as it was, with no moving pass. They build 480 ops and draw 400 a frame. After a turn they take 1.9–9.4 ms (1 of 40 over 8 ms), and the turn shows from frame 41, not 47.
- **The frame that shows a turn** takes 4.8–5.8 ms, down from 24 ms. The backend makes the new view's tinted frames, base and a frame of it ahead, while the view is held.
- **The composer** draws a frame over the last one, only where pictures or the base changed, in more frames: a light step's and a hauled item's too. The still frame takes 4.1 ms and a hauled item's 4.5–5.1 ms.

Left to do:

- The moving pass takes 1.5–6.5 ms a frame on the reference fortress, most of the frames still over 8 ms. Cache its static parts (a creature's tile, a stain), or ask the creatures and the effects only where something moved.
- The held frames that build 480 ops and draw 400 take up to 9.4 ms on a slow runner. Weigh each frame's building by its time, not its ops.

## Progress (2026-12-10, branch t1051-moving)

Still open: a run's new season can have 1–2 frames of 8.4–8.7 ms, and single frames of 15–350 ms come on both branches ([the measurement](../../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)). Done:

- **The moving pass** takes 1.1–1.6 ms, down from 1.9–2.9 ms. It asks the overlays only where liquid lies and the plants only on their crops and stumps, keeps each mover's redraws while nothing changes, and keeps each dwarf's pictures.
- **Held frames are weighed by time** on the game's clock: building stops after `ISO_HELD_BUILD_MS` (a step at least), and the backend draws as many ops as fit in `ISO_HELD_DRAW_MS`. No held frame went over 8 ms in four runs.

Left to do:

- Find the single long frames (a still or hauled frame of 15–350 ms, on the base too): a pause of the page, or a garbage collection the frame's allocations cause.
- The new season's frames of 8.4–8.7 ms.
- The frame at 4× is [its own follow-up](T-1090-iso-frame-at-4x.md).

## Progress (2026-12-10, branch t1090-frame-4x)

Still open: on GitHub's slower runners a new season, a turn or a level change can still have 1–3 frames over 8 ms ([the measurement](../../../reports/audits/2026-12-10-graphics-frame-at-4x.md)). Done:

- **The long single frames, traced.** The page marks each frame over 8 ms; `measure.yml -f perf_env=GRAPHICS_TRACE=1` traces Chromium and reports the garbage collections and the longest other events within each. The long pauses are major collections: a hauled item's frame of 157 ms was 150 ms of one, a session frame of 35 ms 29 ms, a level change's 17.5 ms 14 ms. Frames of 15–20 ms with no collection come at the same frame numbers every run (the played fixture at 4×, a lighting step's layers built again with about 150 tinted frames made): frame work.

| Run (still frame) | Turn, held | Level down | New season |
|---|---|---|---|
| base, fast (2.80 ms) | 1.5–6.7 ms, none over 8 | 0.9–3.7, none | 1.9–8.0, 1 |
| base, slow (5.90 ms) | 3.0–11.1, 7 | 1.9–18.3, 2 | 4.9–10.7, 7 |
| change, slow (4.33 ms) | 2.0–7.7, none | 1.5–6.6, none | 3.7–10.6, 2 |
| change, slow (4.74 ms) | 2.2–8.9, 1 | 1.6–7.2, none | 3.8–8.1, 3 |
| change, slow (4.29 ms) | 1.9–32.2, 2 | 1.6–31.5, 2 | 3.3–9.8, 2 |
| change, slow (4.01 ms) | 2.1–8.0, none | 1.5–5.5, none | 2.8–6.9, none |

Left to do:

- Fewer allocations in the frame, so a major collection comes less often: the draw list's ops and the composer's bookkeeping are made afresh each frame.
- The new season's frames of 8–10.6 ms on a slow runner: its layers built and drawn again.


## Progress (2026-12-10, branch t1051-alloc)

Still open, at low priority: the remaining frames over 8 ms are within what GitHub's runners differ by ([the measurement](../../../reports/audits/2026-12-10-graphics-frame-allocations.md)). In one set of runs started together the still frame took 2.3–4.9 ms (about 1.5×), more than any change here moves a case. Done:

- **Fewer objects a frame.** The renderer's moving ops, the composer's bookkeeping and the bounds work reuse arrays and buffers from frame to frame: a third fewer bytes allocated in most cases (the reference still frames 159 → 104 MB over 60 frames, a session 354 → 266 MB).
- **Major collections are not rarer for it** (12–16 a run in the base, 13–14 in the change). Within the measured frames they land in 3–6 cases a run, at different places each run, in the base and the change alike. Minor collections cost 0.0–0.3 ms a frame. The rest of the page sets when the major ones come: canvases, the measurement's full-frame reads, and the simulation (the item search's spatial queries, [a follow-up](T-1103-spatial-query-allocations.md)).
- **A lighting step's tinted frames are made over the frames its layers are built in.** A paced frame counts a tinted frame asked for first as `ISO_LAYER_TINT_OPS` ops and hands the ops for the backend to make then.

| Run (still frame) | After a turn | After a level down | After a new season |
|---|---|---|---|
| base (3.57 ms) | 1.9–8.1 ms, 1 over 8 | 1.2–5.9, none | 2.5–6.6, none |
| change (2.29 ms) | 1.4–5.9, none | 0.9–4.0, none | 1.7–4.7, none |
| change (3.42 ms) | 1.8–8.1, 1 | 1.5–4.8, none | 2.6–6.0, none |

Left to do: nothing that a measurement on these runners can tell from noise. A runner of steady speed (or the ratio to the still frame of the same run) would show the rest.

## Progress (2026-12-12, branch t-level-lag-mouse)

- A settled view now builds and draws the views a level up and down ahead ([T-NEW level-first-visit](T-1136-level-first-visit.md)): a level change from a view still a while shows from frame 6–9 on the reference fortress, not 25–37 ([the measurement](../../../reports/audits/2026-12-12-graphics-level-ahead.md)). Turns are still built when they happen. The 8 ms margin is not wholly met yet (one frame of 8.3–10.3 ms in some runs), so T-1051 stays open.

## Progress (2026-12-14, branch t-frame-ratio): measured on the normalised frame

Still open: the turn misses the budget on every run, in two frames just before the new view shows; a new season meets it on one run of two. The level changes and the hauled item meet it. Measured on the reference fortress on two runs and a third traced one, with no renderer change; 0 pixels differ in every case. See the [report](../../../reports/audits/2026-12-14-graphics-frame-normalised.md).

| Case (reference fortress) | 49463525565 (still 4.36 ms) | 49463530653 (still 4.36 ms) | 49464410037, traced (still 4.32 ms) |
|---|---|---|---|
| One item hauled a tile every frame (median) | 3.24 ms → 2.97 | 3.28 → 3.01 | 3.70 → 3.43 |
| After a quarter turn (longest of 60) | frame 40: 27.52 → **25.22**; frame 38: 15.54 → **14.24** | frame 40: 31.12 → **28.58**; frame 38: 15.06 → **13.83** | frame 40: 31.76 → **29.37**; frame 38: 15.89 → **14.70** |
| After a level down | 4.70 → 4.31 | 4.45 → 4.09 | 5.49 → 5.08 |
| After a level down from a still view | 3.86 → 3.54 | 3.40 → 3.12 | 3.51 → 3.25 |
| After a level up from a still view | 5.82 → 5.34 | 4.95 → 4.54 | 5.35 → 4.95 |
| After a new season (as a lighting step) | 5.17 → 4.74 | frame 59: 13.50 → **12.40** | frame 29: 19.34 → **17.88**; frame 23: 13.93 → **12.88** |

(raw → normalised, ms; bold: over 8 ms normalised.)

- **The turn.** The first frame after the turn is not the spike: it takes 3.3–3.9 ms (3.0–3.6 normalised), and the held frames after it stay under 6 ms normalised. The spike is frames 38 and 40, the frames that make the held-back view's base ready (`readyNext`, up to `ISO_READY_LAYERS_PER_FRAME` = 32 layers a frame, 404 and 368 ops), just before the view shows at frame 41. They take 13.8–14.7 and 25.2–29.4 ms normalised: frame 40 is 3.2–3.7× the budget. They are the same frames with the same ops on every run, and the trace finds no garbage collection in them: this is frame work, not noise.
- **The new season.** Run 1 is within. Run 2 has one frame over (frame 59, 12.40 normalised, 10.7 ms of it drawing the levels next to the view ahead). The traced run has two (frames 23 and 29), and the trace puts 8.7 ms and 15.3 ms of them in garbage collection. Run 2's frame was not traced (its drawing ahead takes 0.5–1.6 ms in the frames round it), but it is very likely the same: the long frames land at different frames on each run, as in t1051-alloc's measurement, and a new season's other frames stay under 5.1 ms normalised.

Proposal (not done; the code is unchanged):

- **Spread the base's readying by time, not by a count of layers.** Held frames already weigh their building and drawing by `ISO_HELD_BUILD_MS` and `ISO_HELD_DRAW_MS`. Weigh the base's 32 layers a frame the same way, and the two spikes become ~5–8 frames of the held view's usual cost, with the turn shown about 0.1 s later. That would meet the budget with one rule. Its cost to see first: how much later the turn shows.
- **Or give a turn its own budget.** A turn is not a steady frame: one comes when the player turns the camera, and the view is held, so nothing on screen moves badly when a frame is late. If the owner prefers the turn to show as soon as it does now, a turn's frames could be judged by their own budget, for example no frame over 33 ms normalised (two display frames at 60 Hz) and at most two frames over 8 ms a turn. Today's frames would meet it (29.4 ms at most). I prefer the first: it keeps one rule, and the delay is small.
- **The new season's long frames are collections.** Under the rule as written they count. Weigh them by whether the frames' own allocations bring the collections on (t1051-alloc found the page's other work sets when they come), or judge a run of frames after a change on its frames with no major collection in them, as traced.

## Progress (2026-12-14, branch t1051-turn): done

Every case meets the budget under the rule of two runs (the second decision above) on both fixtures, with 0 pixels differing. See the [report](../../../reports/audits/2026-12-14-graphics-turn-ready-by-time.md).

- **What made the turn's spikes.** The profile put them in the frame drawn ahead from the base, not in the base's layers. It was drawn twice, once for each time the list is handed over, and the first was thrown away. Each made the new view's creatures' runs on their pages in its midst, and each draw from a page just drawn on waited for it.
- **The frame ahead once.** The renderer marks the list's last handing (`DrawList.nextShows`), and only that one gets a frame drawn ahead.
- **The runs first.** Its runs go on their pages first, in frames of their own, as many a frame as any frame makes.
- **By time.** The base and the frame ahead are drawn in steps, `ISO_READY_STEPS_PER_FRAME` before a frame is timed, then as many as fit in `ISO_READY_DRAW_MS` on the clock (`ISO_READY_STEPS_MIN` to `ISO_READY_STEPS_MAX`). The frames that make the view ready now stay under 6.1 ms normalised.
- **When the turn shows.** From frame 48 on the faster run, not 41: 0.12 s later. On a slow runner it shows from frame 54.
- **The budget over two runs.** `twoRunVerdict` (`test/perf/graphics-frame.ts`) and `test/perf/graphics_budget_verdict.test.ts` judge two runs' results. The rule is in performance-budget.md § Rendering budget.
- **The one-offs left.** On the slow run: the frame that shows a turn (8.52 ms normalised, its first moving pass over the new view) and a new season's frame 51 on the played fixture (8.97).
- **The new season's long frames.** A trace with allocations found no burst of the new season's own, so nothing was cut.
