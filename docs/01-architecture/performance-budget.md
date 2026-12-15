# Performance Budget

**Owner:** architecture · **Depends on:** [tech-stack.md](tech-stack.md), [simulation-core.md](simulation-core.md)

## Reference scenario

The *reference scenario* is: standard map, year 3, 80 dwarves, 120 tame and wild animals, 25,000 items, 600 buildings, 60 zones, a river crossing the map, one breached cavern, a 40-tile waterfall channel running, at speed 4× on a 2020 mid-range laptop (4-core, integrated graphics) in Chrome. Two saved fixtures stand for it (§ Reference fixtures).

Target: average tick ≤ 6 ms, worst tick ≤ 20 ms, so that 4× (80 ticks/s) fits in a 16 ms frame with `MAX_TICKS_PER_FRAME` = 8 leaving room for rendering.

## Reference fixtures

- **The reference fortress** (`test/fixtures/reference-fortress.deepholm`, built by `test/perf/scripted-reference.ts`) is the reference scenario with a settlement on it: every workshop that has recipes, twelve of them with a standing order its stock can feed; six farm plots (two surface, four cave) with a crop for every season and seeds; food, drink and a still; two squads of six with gear in stock and a barracks each, one on Train; a hospital with beds, a chest and supplies; a trade depot; a gate with a door set to lock on alert, a drawbridge on a lever and four cage traps; ten stockpiles of 5×5 (three of them for drink, in barrels) with the presets a played fortress uses; and labors set by profession templates. Its 25,000 single items lie spread over the map, loose, as stock does in a played fortress.
- **The furniture fixture** (`test/fixtures/reference-fortress-furniture.deepholm`) is the first 80-dwarf fixture: the same map, channel, cavern, dwarves, animals and 25,000 items, with 600 pieces of furniture and sixty small zones, and no workshop, farm plot, squad, wounded dwarf, trap or caravan.

Every budget in the table below was measured on the furniture fixture, and `per-system.test.ts` and `perf_reference.test.ts` hold them there, so that no number changes meaning silently. On the furniture fixture systems 07 plants, 12 workshops, 16 combat, 17 health, 19 defense and 20 trade have nothing to do: their figures there read *not exercised*. They are measured on the reference fortress, and the figure is reported in the dated report [`2026-10-16-reference-fortress.md`](../../reports/audits/2026-10-16-reference-fortress.md) and gates nothing until a task makes it pass: the reference fortress's average tick is far above the target (the job board, T-345 and T-344), and the budget of a system on it is *unmeasured* in the sense of `process/agent-workflow.md` until then.

## Per-system tick budget (average, amortized over cadence)

| System | Budget (ms) | Dominant cost | Mitigation |
|---|---|---|---|
| 03 terrain | 0.10 | Designation scans | Designations kept in a sorted list, not scanned from the grid |
| 04 fluids | 1.25 | Active tiles | Active set per chunk; settle after `FLUID_SETTLE_STEPS`; water at cadence 2, magma 4; batch `FluidsChanged` per chunk; the pressure search reads the fluid bytes directly and a tile looks for magma contact only when magma lies beside it |
| 05 materials | 0.15 | Fire spread, freeze checks | Only burning tiles and outdoor water tiles are visited |
| 06 weather | 0.02 | Snow cover updates | Only outdoor chunks |
| 07 plants | 0.15 | Growth timers | Per-hour accumulation; crops and saplings in lists |
| 08 animals | 0.80 | Behavior and movement | Bounded perception radius; wild animals far from dwarves think every 10 ticks |
| 09 foraging | 0.05 | Target search | Candidate lists cached per species |
| 10 dwarves | 0.50 | Needs, behavior selection, movement | Behavior selection only when idle or on need threshold; movement is a cheap step; the water search reads the fluid bytes of a row four at a time and skips the empty ones, the rows nearest the dwarf first and only the tiles the best found so far leaves in reach; a barrelled drink's candidates are ranked once for a dwarf's next search from the same tile |
| 11 jobs | 0.60 | Assignment | Idle workers only; candidate set bounded to 32 jobs by labor and connectivity; hauling batched; the calls for patients read only the jobs that may call |
| 12 workshops | 0.10 | Timers | Only active workshops |
| 13 items | 0.30 | Decay, stock counts, hauling's searches | Rot only for items with a rot timer, kept in a bucket queue by expiry; stock counts incremental; a hauling pass asks each stockpile once per kind of good and scans again only the stockpile its last haul reserved in; the tiles out of the way kept by block while its tiles, stockpiles, zones and buildings stand, only their items read again; the waiting goods grouped by kind for the hauls' turns; the goods without a home sent back to the set `NO_HOME_RETURNS_PER_TICK` an items tick, not all at once, when a full stockpile gains room; the hourly sweep reads only the goods without a home that were found loose on a stockpile while the stockpiles' tiles stand, and a new good is written straight into its container; the reservation sweep reads its jobs without a copy (11's `jobs.peek`), and the tiles out of the way, less the reserved ones, kept through a tick's reservations |
| 14 buildings | 0.10 | Room detection | Only rooms whose zone or tiles changed |
| 15 morale | 0.20 | Thought decay, mood | Per-hour; thoughts as small arrays |
| 16 combat | 0.20 | Attack resolution | Only creatures with a target |
| 17 health | 0.10 | Bleeding, healing | Only wounded creatures in a list |
| 18 threats | 0.20 | Hostile AI | Party-level goals; individuals reuse party paths; one shared fortress-creature snapshot per threat step; loot search bounds bestUnattendedItems to same-z Chebyshev square |
| 19 defense | 0.05 | Trap checks | Trap tiles indexed; check on entity step events, not per tick scans |
| 20 trade | 0.02 | Schedule | Per-hour |
| 21 immigration | 0.01 | Daily | Negligible |
| 22 pathing | 0.75 | A* | Budget of `PATH_NODES_PER_TICK` expansions; connectivity precheck; route cache; requests queued by urgency; the open set a heap in typed arrays |
| core | 0.30 | Events, commands, calendar, spatial index | Batched events; bucket updates on movement only; the entity store's sorted index lists merged at the next read |
| **Total** | **5.95** | | |

The pathfinding budget is the one that stretches: if the budget is exhausted in a tick, remaining requests wait, and the requester's brain idles for that tick. This degrades gracefully: creatures pause for a few ticks under load instead of the frame stalling.

## Memory budget

| Area | Budget | Note |
|---|---|---|
| `Map3D` grids | 4 MB | 8 bytes per tile |
| Chunks | 1 MB | includes spatial buckets |
| Entities and components | 40 MB | 25,000 items dominate; components are compact records |
| Pathfinding | 8 MB | connectivity labels (`Uint16Array` per movement class), open and closed sets reused |
| Registry | 4 MB | tables and derived indices |
| Presentation | 20 MB | atlases per zoom, cell buffers |
| Save (uncompressed) | 8 MB | |
| Total steady state | ≤ 300 MB | including JavaScript heap overhead |

## Rendering budget

- Full redraw of the viewport (up to 160 × 60 cells) from the atlas: ≤ 4 ms at zoom 1. The compose alone of a 160 × 60 view of the played fortress takes 2.25 ms (median of 400) in Node on GitHub's runners (`test/perf/compose_timing.test.ts`, `measure.yml`'s `timing` suite; [the first measurement](../../reports/audits/2026-12-09-compose-timing.md) found 8.2 ms, a third of it the surface variety's noise). The surface variety's cells are kept by map column and drawn again only when the tile's kind, colour or level, or the biome, changes (`render/surface.ts`'s `SurfaceMemo`), so the noise is not hashed every frame; the canvas draw is not in this figure.
- The compositor does one pass over visible cells and one over entities in visible chunks.
- The sidebar and status bar are text cells in the same pass.
- No per-frame allocations in the hot path: cell buffers are reused.

In graphics mode (23 § Graphical mode), on the reference fortress at a 1920 × 1080 window and the `Auto` zoom:

- **The frame's 8 ms is judged on the normalised frame, not the raw time** (decided 2026-12-14). GitHub's runners differ in speed by about a quarter, and a frame moves with them: the frame at 4× at zoom 1 is about twice the still frame of its own run. So a frame's time is normalised to its run: normalised frame = frame ms × (4.0 / the same run's still frame ms), the still frame being the median still frame of the reference fortress at zoom 3 in that run (`measure.yml`'s `graphics` suite). That is what the frame would take on a runner whose still frame takes 4.0 ms. A case meets the budget when its normalised frame is within 8 ms on two runs: a steady case (the still frame, an item hauled, the game at 4× at each zoom) by its median, the frames after a change (a turn, a level change, a new season or lighting step) by every frame. The browser measurement prints every case raw and normalised, and ends each fixture with the budget's cases against 8 ms normalised. The raw figures below are kept as measured.
- **A frame over 8 ms normalised fails only if it recurs** (decided 2026-12-14, second): if it is over in the same case on both runs, the same frame give or take `RECUR_FRAMES` (2: work weighed by time on the clock moves a frame or two from run to run), or a steady case's median over on both. A one-off frame, over on one run alone, is noted, not failed. A trace (`GRAPHICS_TRACE=1`) tells what lies behind one: a garbage collection is noted as such; a repeatable allocation burst behind it is cut where that is cheap. `test/perf/graphics_budget_verdict.test.ts` judges two runs' results so (`twoRunVerdict` in `test/perf/graphics-frame.ts`): `GRAPHICS_BUDGET_RUNS=<run 1's graphics-frame-browser.json>,<run 2's>`.

- Building the frame's draw list from the scene and the camera: ≤ 3 ms. Drawing it: ≤ 5 ms with the static layers cached, so a frame stays within 8 ms. Measured in Chromium on GitHub's runners at zoom 3: 2.0 ms and 3.7 ms, 5.8 ms a frame; with one item hauled a tile every frame, 6.8–8.2 ms ([the measurement](../../reports/audits/2026-12-08-graphics-frame-budget.md); `measure.yml`'s `graphics` suite). At zoom 1, the `Auto` zoom of a 1920 × 1080 window, with the game at 4× (every creature in view moving each frame): 8.39 and 8.52 ms on two runners whose still frame takes 4.36 ms, 7.68 and 7.82 ms normalised, within the budget ([the measurement](../../reports/audits/2026-12-14-graphics-frame-normalised.md); 7.7–9.0 ms raw on runners whose still frame takes 4.2–4.9 ms [three passes before](../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-7.md); 9.7–11.6 ms [a pass before](../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-6.md); 11.5–14.2 ms [two passes before](../../reports/audits/2026-12-12-graphics-frame-at-zoom-1-pass-2.md), 13.9–15.1 ms [at first](../../reports/audits/2026-12-10-graphics-frame-at-zoom-1.md)). At zoom 3 and zoom 4 with the game at 4×: 7.2–7.8 ms and 4.7–5.6 ms on runners whose still frame takes 4.7–5.8 ms ([the measurement](../../reports/audits/2026-12-12-graphics-frame-at-4x-pass-2.md)). The world's ticks at 4× (80 a second) on the reference fortress take about as long again, 6–7 ms a frame in Chromium, with a tick of 40–220 ms every 50 ticks: the game at 4× there is bound by the simulation, whose average tick is above the 6 ms target.
- Redrawing one chunk's static layer after it turns render-dirty: ≤ 2 ms (measured: 1.3–2.2 ms in Chromium for a surface chunk of the reference fortress). A lighting step or a new season builds the layers in view again over the next frames, at most `ISO_LAYER_REDRAWS_PER_FRAME` layers and `ISO_LAYER_BUILD_OPS_PER_FRAME` ops a frame, drawing the old layer until its new one is ready; a turn or a level change holds the view last drawn, drawing the list it last drew as it was, while the new view's layers are built `ISO_HELD_BUILD_OPS_PER_FRAME` ops a frame (and no more once the frame has taken `ISO_HELD_BUILD_MS`) and drawn into the canvas backend's keeping `ISO_LAYER_DRAW_OPS_PER_FRAME` ops a frame (as many as the frames before drew in `ISO_HELD_DRAW_MS`); the backend then makes the new view's tinted frames, its base and a frame of it ahead, and the frame that shows it draws again only what moved since. Those frames do not yet all keep within 8 ms: a run's new season can have one or two frames of 8.4–8.7 ms. Judged on the normalised frame over three runs ([the measurement](../../reports/audits/2026-12-14-graphics-frame-normalised.md)), the level changes (at most 5.3 ms normalised) and a hauled item (3.4 ms) are within; after a turn the two frames that made the held-back view's base ready took 13.8–14.7 and 25.2–29.4 ms normalised on every run (the frame drawn ahead from it, drawn twice, making the new view's creatures' runs in its midst); since T-1051's readying by time (the runs made first, the frame drawn ahead once, `ISO_READY_DRAW_MS` of steps a frame) those frames stay under 6.1 ms normalised on two runs and the turn shows 0.12 s later, from frame 48 ([the measurement](../../reports/audits/2026-12-14-graphics-turn-ready-by-time.md)); a new season's frames stay under 5.1 ms normalised but for one or two frames in two runs of three (12.4–17.9 ms), the traced ones garbage collections. Measured in Chromium on GitHub's runners on the reference fortress over four runs: after a turn 1.6–7.8 ms over the 41–46 frames the view is held (none over 8 ms), and 3.2–5.9 ms for the frame that shows the new view, 0.70–0.78 s after the turn; after a level down 1.4–6.4 ms over 24 frames. A settled view builds and draws the views a level up and down ahead, `ISO_AHEAD_BUILD_MS` and `ISO_AHEAD_DRAW_MS` a frame, so a level change from a view still a while shows the new view from frame 6 (down) or 9 (up) on the reference fortress, 0.10–0.15 s, not 25 or 36–37, and from frame 7 or 8 on the played fixture, not 17 or 19; the still frames that build and draw it take 1–2.5 ms more until it is done ([the measurement](../../reports/audits/2026-12-12-graphics-level-ahead.md)); after a new season 2.1–8.7 ms (at most 2 of 60 over 8 ms). The still frame takes 2.7–4.5 ms, its moving pass 1.1–1.5 ms, and a frame with an item hauled 3.0–5.1 ms ([the measurement](../../reports/audits/2026-12-10-graphics-moving-pass-and-snow.md)). At 4× the reference fortress's frame is not yet within 8 ms on every runner: it takes 6.2–6.6 ms on the runners whose still frame takes 2.3–3.2 ms and 8.7–10.0 ms on those whose still frame takes 4.0–4.7 ms, about twice the still frame, the composer drawing again the cells of about 350 of the 620 moving pictures in view ([the measurement](../../reports/audits/2026-12-10-graphics-frame-at-4x.md)); on a fast runner its canvas draws take about 2 ms, the moving pass about 2 ms and the wait for the GPU to finish the frame about 1 ms. A snowfall's staggered snow (23 § Graphical mode › Terrain pictures: each chunk built again at `ISO_SNOW_STAGGER_STAGES` stages) adds little to it. Dusk and dawn are `ISO_LIGHT_PARTS` (4) lighting steps each, a quarter of a game hour apart (0.6 s at speed 1, 0.16 s at 4×), and an overcast, rainy or stormy day one or two more. Each builds the layers in view again as a new season does: measured in Chromium on GitHub's runners (`measure.yml`'s `graphics` suite, which reports the frame by which every layer is built again), on the reference fortress every layer within 44 frames, 3.6–9.1 ms each, 2 of them over 8 ms; on the played fortress within 17 frames, 1.9–4.0 ms. At 4× on the reference fortress the next part comes before the last is built everywhere, so the view's edge takes the light a part late; no frame builds more.
- The sprite atlas is drawn once, when graphics mode first starts (glyph mode loads no art: [graphical-mode.md § Loading](graphical-mode.md#loading)), in ≤ 1.5 s (measured: 1.31 s cold in Chromium in the release build, its 7,329 frames on four pages, the workshops' 2,220 frames about half of it) and holds ≤ 64 MB of pages and tinted frames (measured: 32.6 MB, its pages as bytes and as canvases, 16 MB each, and at most `SPRITE_TINT_CACHE` tinted frames, 0.6 MB when it was 512; 2.6 MB at 2,048 after every case of the frame measurement below) ([the measurement](../../reports/audits/2026-12-09-graphics-atlas-and-memory.md); `test/perf/atlas-build.spec.ts`, `measure.yml`'s `graphics` suite). The presentation memory budget is 100 MB in graphics mode. The canvas backend keeps at most `ISO_LAYER_CANVAS_BYTES` (60 MB) of layer canvases, the least recently used let go first. Measured on the reference fortress after the still view, four turns, a level down and a new season: 153 kept layers of 59.92 MB, the composer's base and frame 2.3 MB, a second base and frame for the views it draws ahead 2.3 MB and 1,435 tinted frames 2.6 MB, about 99 MB with the atlas ([the measurement](../../reports/audits/2026-12-10-graphics-view-change-ahead.md)).
- The graphical interface draws the same cells as the glyph interface plus their marks, within the glyph budget's 4 ms.

## Generation budgets

- World generation, standard size: ≤ 2 s, done in stages with a progress callback so the preview can animate.
- Local map generation: ≤ 1.5 s.
- Save: ≤ 1 s of simulation pause; load: ≤ 1.5 s.

## Measurement

`host.stats()` exposes per-system timings (moving average and last worst case). Diagnostic moving-average windows cover one simulated second (`SIM_TICKS_PER_SECOND` ticks, 20 ticks), including zero-cost cadence ticks, alongside lifetime totals and worst cases. The application injects its platform `Clock` on host creation and load.

Optimized candidate and spatial views avoid altering saved state or tie-break order:
- Derived indexes (tile/kind, item type/chunk/carrier/container, rotten-source, and static activity indexes) rebuild cleanly on load and invalidate incrementally on owned component/API mutations through the item API, leaving reachability, flags, occupancy, and slot/id tie orders intact.
- `ItemsReader.carriedItems` supplies held ammunition directly.
- `bestUnattendedItems` maintains per-tile value maxima in cached value bands ranked by value and entity slot (allowing thief and loot goals to stop after finding a reachable winner in top bands). For party loot searches (18), `bestUnattendedItems` accepts optional `from` and `radius` bounds restricting evaluation to the same-z Chebyshev square; if items excluded by party loot remain loose or in worlds lacking the item reader, the fallback full spatial search runs. Stockpile classification and connectivity are evaluated live.

The worst tick of a fixture is measured on its work, not on the machine's noise. One tick's time carries a collection, the scheduler or a late compilation: over five quiet runs of the same 2,000 ticks the worst single tick moved between 34.5 and 42.2 ms on the played fortress and between 35.3 and 43.9 ms on the furniture fixture. The tier therefore loads the fixture three times, runs the same 2,000 ticks in each pass, takes each tick's least time over the three passes, and holds the largest of those to the bound. The least of three passes cannot see a stall that comes once (a collection, a one-time cost in the process), so the single-pass worst is held to a loose 80 ms of its own: it measured 32.8 to 60.1 ms over twelve quiet runs. Over five runs that figure fell on the same tick every time and moved between 23.9 and 28.0 ms on the played fortress (a weather change of many tiles, handled by 04 and 14) and between 29.2 and 30.2 ms on the furniture fixture (needs searches that start on one tick for many of the 80 dwarves).

Acceptance tests in `04-implementation/acceptance-tests.md` include a performance scenario that runs the reference fortress for 2,000 ticks in headless mode and asserts the budget with a 2× tolerance on CI machines.

## Load shedding rules

The application measures completed simulation ticks over consecutive wall-time sample windows of at least one second (`LOAD_SHEDDING_RATE_SAMPLE_MS = 1_000`), including explicit host steps; a completed window supplies tick rate evidence over its full interval.

Thresholds:
- Rate strictly below 80% (`LOAD_SHEDDING_RATE_PERCENT`) for 2 seconds (`LOAD_SHEDDING_ENGAGE_MS = 2_000`) engages shedding rules 1, 2, and 3.
- Rate at or above 80% for 5 seconds (`LOAD_SHEDDING_RECOVER_MS = 5_000`) disengages rules in reverse order (3, 2, 1).
- Interruptions: Pause, hidden browser tabs (`visibilitychange` resets the sampling clock even when requestAnimationFrame is suspended), frame reset, and requested speed changes interrupt continuous observation and reset the window. New games and loads initialize with clean policy flags (load shedding flags are unsaved runtime state).

Rules:
1. The status bar shows the speed indicator in yellow and adds the localized text "slow" for accessibility.
2. Pathfinding allocates a shared non-dwarf expansion pool capped at half of `PATH_NODES_PER_TICK` (`LOAD_SHEDDING_PATH_DIVISOR = 2`) within the unchanged global pool. Dwarf species (including merchants and hostiles without `Brain`) retain full eligibility, and interrupted searches preserve their queue state.
3. Wild animal brains run every 20 ticks (`WILD_LOAD_SHEDDING_THINK_TICKS` in `animals/constants.ts`) instead of every 10 when far from dwarves. Near wild animals and tame animal cadence/movement remain unaffected.

Named constants are defined in `src/core/performance-constants.ts` (`LOAD_SHEDDING_*`) and `src/systems/animals/constants.ts` (`WILD_LOAD_SHEDDING_THINK_TICKS`). Nothing about game rules changes; only the pace of non-critical thinking.
