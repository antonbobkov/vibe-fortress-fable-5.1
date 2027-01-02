# Tooling

**Owner:** implementation · **Depends on:** [`../01-architecture/tech-stack.md`](../01-architecture/tech-stack.md)

## package.json (dependencies)

Runtime: none. Dev: `typescript`, `vite`, `vitest`, `@vitest/coverage-v8`, `jsdom`, `fast-check`, `@playwright/test`, `eslint`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`, `eslint-plugin-import`, `prettier`, `@types/node` (types only: the configuration files, the scripts and the tests use Node's built-in modules).

Scripts: `dev` (vite), `build` (tsc --noEmit && vite build), `typecheck` (tsc --noEmit), `test` (vitest run: unit, every scenario, property, golden), `test:saves` (vitest run -c vitest.saves.config.ts: saves of earlier versions), `test:e2e` (playwright test), `test:perf` (vitest run -c vitest.perf.config.ts), `lint` (eslint src test scripts), `content:check` (node scripts/content-check.mjs: validates JSON tables against the schemas, cross-references ids and checks that every map glyph is in the glyph set), `golden:update` (node scripts/golden-update.mjs <name>), `docs:check` (node scripts/docs-links-check.mjs: fails on a broken relative link in `docs/`, `reports/`, `agents/` or the root `README.md`), `gate` (node scripts/gate.mjs [label]: runs all of the above and writes `reports/gates/<label>-gate.md`; the label defaults to the date), `hash` (node scripts/world-hash.mjs <save>), `screenshot` (node scripts/screenshot.mjs <save> [options]: a PNG of a save, § Screenshots), `record` (node scripts/record.mjs [options]: an animated PNG of the graphical map, § Clips), `music:render` (node scripts/render-tunes.mjs <out-dir> [tune-id ...]: renders tunes to WAV files with the instrument model of `src/platform/audio.ts`, to listen to offline; [`../03-content/music.md`](../03-content/music.md)), `sounds:render` (node scripts/render-sounds.mjs <out-dir> [sound-id ...]: renders the sound effects to WAV files through `src/platform/sound-synth.ts` itself, to listen to offline; [`../03-content/sounds.md`](../03-content/sounds.md)). [`../process/testing-strategy.md`](../process/testing-strategy.md) is the authority on test tiers and commands.

## tsconfig

`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `target ES2022`, `module ESNext`, path aliases `@platform/*`, `@core/*`, `@content/*`, `@systems/*`, `@render/*`, `@ui/*`, `@app/*` → `src/<layer>/*`.

## ESLint boundaries

```js
// eslint.config.js (excerpt)
const boundaries = [
  { from: 'src/core',     deny: ['@systems', '@render', '@ui', '@app', '@content'], allow: ['@platform/interfaces'] },
  { from: 'src/content',  deny: ['@systems', '@render', '@ui', '@app', '@platform'] },
  { from: 'src/systems',  deny: ['@render', '@ui', '@app', '@platform'] },
  { from: 'src/render',   deny: ['@app', '@platform/storage'], denyPattern: ['@systems/*/state', '@systems/*/tick', '@systems/*/rules'] },
  { from: 'src/ui',       deny: ['@app'],                      denyPattern: ['@systems/*/state', '@systems/*/tick', '@systems/*/rules'] },
  { from: 'src/systems/*', denyPattern: ['@systems/!(<self>)/state'] },   // no system imports another's state.ts
];
// every row is enforced twice: by the core no-restricted-imports rule over the alias specifiers (the form
// source files use), and by eslint-plugin-import's no-restricted-paths zones for relative cross-layer imports,
// which cannot see a path alias
```

Additional rules, in `src/core`, `src/systems` and `src/content`: `no-restricted-globals` for `Date` and `performance`, and `no-restricted-properties` for `Math.random`, `Date.now`, `performance.now` and the functions of `Math` whose last digits differ from browser to browser (`hypot`, `exp`, `sin` and the rest), and `no-restricted-syntax` for `**` with an exponent that is not written as a number (a global rule can only ban a whole identifier, and `Math` must stay usable). In `src/systems` and `src/core`: `no-restricted-syntax` forbidding `for...of` over a `Map` or `Set` iterator method (`.keys()`, `.values()`, `.entries()`, and `.forEach`), except on `Object`, `Array` and `Reflect`; use the sorted helpers. A bare `for (const x of map)` cannot be told from an array loop without type information, so it is left to review and to the determinism scenario. Everywhere: `@typescript-eslint/switch-exhaustiveness-check`.

## Test layout

```
test/
  unit/            per-module rule tests (pure functions in rules/)
  scenarios/       one file per scenario id from acceptance-tests.md; a shared runner builds the world from the scenario spec
  property/        fast-check invariants (fluid conservation, determinism under commands, save round-trip, …)
  golden/          world hashes and render cell buffers for fixed seeds; updated only by an explicit script with a commit message noting the change
  e2e/             Playwright specs against the real app
  fixtures/saves/  one save per published formatVersion
  perf/            reference fortress builder and the budget assertions
scripts/
  content-check.mjs   schema + id cross-reference + glyph set over src/content/*.json
  world-hash.mjs      reads a save container and prints its header and world hash
  export-tables.mjs   converts docs/03-content Markdown tables to src/content JSON; the JSON is committed
  golden-update.mjs   rewrites a golden file and prints the diff summary
  replay.mjs          replays a season's command log from a save
  screenshot.mjs      draws a save's map or whole screen as a PNG (§ Screenshots)
  record.mjs          records a clip of the graphical map as an animated PNG (§ Clips)
  render-tunes.mjs    renders the tunes of music.md to WAV files to listen to
```

## CI

GitHub Actions runs nothing on push. Both workflows start only on demand. Golden changes require a reviewer.

| Workflow | What it runs | Time |
|---|---|---|
| `.github/workflows/ci.yml` (Verification) | The six static checks, the build and the old saves (`npm run test:saves`, in the same job, the shortest); `npm test` split into five parallel shards, with input `order=<any word>` in an order drawn from the word; `npm run test:e2e` (all of it in Chromium, one spec in Firefox and WebKit, and one old save for a day in all three), whose artifact holds its log, the Playwright results and the screenshots the specs save (`reports/screenshots/`) | about 12 minutes |
| `.github/workflows/measure.yml` (Measure), input `suite` | `sweep`, with input `shifts` (`0,50,100,150` by default): the twenty-seed file (`test/perf/three_years_seeds.test.ts`) once per seed and shift, the same commit played that many ticks later, one job each; then a verdict job pools the sweeps (`test/perf/three_years_sweep_verdict.test.ts`) and judges the change by testing-strategy.md § The twenty-seed sweep, then pairs the sweep with master's drift reference and, with input `base=<run id>`, with that sweep (§ Pairing two sweeps). With input `rejudge=<run id>` it plays no seed and runs the verdict job alone over that run's results | about 40 minutes with free runners (80 jobs); longer behind other runs; `rejudge` about 2 minutes |
| | `instrument`, with input `shifts` (`0,1,2,3,4,5,6,7` by default): the annual wildlife instrument (`test/perf/wildlife_year.test.ts`) once per shift, the same commit played that many ticks later, one job a shift; then a verdict job pools them (`test/perf/wildlife_year_verdict.test.ts`) and judges the change by testing-strategy.md § Annual wildlife survival | about 15 minutes with free runners |
| | `three_years_main`: the long economy run (`test/perf/three_years_main.test.ts`) | about 8 minutes |
| | `scenario`, with input `scenario=<id>`: one scenario from `test/scenarios`, such as `defence_year` or `pp_defence` | a few minutes |
| | `timing`: the timing tests (`test/perf/per-system.test.ts`, `test/perf/perf_reference.test.ts`), to see how quiet a runner is | a few minutes |
| | `defence_seeds`, with input `watch` (the script's cadences in ticks, `20,25,30,35,40,45,50,55` by default): `defence_year` on its eight seeds (`test/perf/defence_year_seeds.test.ts`) once per seed and cadence, one job each; then a verdict job pools the rows (`test/perf/defence_year_seeds_verdict.test.ts`) and judges the set rules on their mean over the cadences (testing-strategy.md § `defence_year`) | about 25 minutes with free runners (64 jobs) |

The repository is public, so the runners (4 vCPU, 16 GB) cost nothing. A job stops at 6 hours. Runs on GitHub give the same numbers as local runs: the annual instrument's row matched the local reference exactly on 2026-11-05.

**Slow screens.** `test/perf/slow-screens.mjs` opens every fortress panel and full screen on a copy of a save in headless Chrome at 1920×1080, presses its usual keys, moves the pointer over it and leaves it open while the game runs, and prints the main thread's processor time for the longest key and for a running frame (so other programs on the machine disturb it little): `npx vite build --mode test --minify false --outDir <dist>`, then `node test/perf/slow-screens.mjs <dist> <save> <out.json> [graphics|glyphs]`. `ONLY=orders,mood` picks cases by the start of their names, `PASSES` how often each is run (the quickest counts), `PROFILE=1` adds where the running frames went, and `TEXTS=<file>` writes the screen's text after every key, to compare two builds.

**How the unit suite is split (T-1396).** `vitest.config.ts` sets `sequence.sequencer` to `test/duration-sequencer.ts`, which shards and orders the test files by their recorded durations in `test/unit-durations.json` (seconds of test time per file on a ci.yml runner, the median of several green runs). `--shard=i/5` hands each file, longest first, to the shard with the least recorded time so far, so the five jobs get even shares. Within a job the files run a project at a time, those that run alone first, since a process is handed on only between files of one project ([testing-strategy.md § Shared processes](../process/testing-strategy.md#shared-processes)), and the longest of a project first. It changes only where and when a file runs, never what runs. A file the table lacks counts as 2 seconds. Refresh the table when a new long file lands or the shards drift apart: `node scripts/unit-durations.mjs <run-id> <run-id> <run-id>` with three or more green ci.yml runs of the current suite, then commit `test/unit-durations.json`. No shard is shorter than its longest file (`defence_year`, six to ten minutes).

### Running tests on GitHub

Tests of ten minutes or more locally always run here; five to ten minutes by judgement, preferring GitHub; new tests, quickly failing ones and fast iteration may stay local; fall back to local runs if Actions is unavailable for a long stretch (agent-workflow.md § Verifying, an experiment since 2026-11-05). Long ones: the full `npm test`, the e2e suite, the annual instrument, the twenty-seed sweep, `three_years_main` and `defence_year`. Short runs stay local: single test files, the arenas, one-seed probes.

1. **Push the branch.** The runner checks out the pushed commit, not your working tree, so commit and push first: `git push -u origin <branch>`.
2. **Start the run.**

   ```
   gh workflow run ci.yml --ref <branch>                                          # npm test (5 shards), e2e, checks, build
   gh workflow run measure.yml --ref <branch> -f suite=sweep                     # the twenty-seed file: four shifted sweeps and the verdict
   gh workflow run measure.yml --ref <branch> -f suite=instrument                # the annual wildlife instrument: eight shifts and the verdict
   gh workflow run measure.yml --ref <branch> -f suite=year_one                  # year_one at sixteen shifts, four to a job, and the verdict
   gh workflow run measure.yml --ref <branch> -f suite=three_years_main          # the long economy run
   gh workflow run measure.yml --ref <branch> -f suite=scenario -f scenario=defence_year
   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/<arena>.test.ts -f perf_env="<ARENA_FLAG>=1 <OUT>=out/arena.jsonl"   # an arena or a probe
   gh workflow run measure.yml --ref <branch> -f suite=long_session -f cases='["LONG=play LONG_HOURS=5 …"]'   # the built game in a browser for hours (`process/testing-strategy.md` § The long session)
   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/<probe>.test.ts -f cases='["KEY=a","KEY=b"]' -f max_parallel=4   # one perf file once a case, a job each; a sweep takes max_parallel too
   ```

   GitHub's API sometimes answers a start with HTTP 500 or 502. Wait a few seconds and run the same command again; nothing was started.
3. **Find the run id.** `gh run list --workflow <ci.yml|measure.yml> --branch <branch> -L 1` prints it with its status. Check that its commit is the one you pushed: `gh run view <id> --json headSha -q .headSha`.
4. **Wait for it in the background.** Poll, do not sleep in the foreground:

   ```
   until [ "$(gh run view <id> --json status -q .status)" = completed ]; do sleep 60; done
   gh run view <id> --json conclusion,jobs -q '.conclusion, (.jobs[] | .name+" "+.conclusion)'
   ```

   Several runs can go at the same time, on one branch or many; they do not share a machine with you or with each other.
5. **Read the result.**
   - `gh run view <id> --log-failed` prints only the failed steps: the quickest way to see which test or assertion broke.
   - `gh run view <id> --log` prints everything. Vitest output on the runner is coloured; strip it with `sed 's/\x1b\[[0-9;]*m//g'` before you grep.
   - `gh run download <id> -D <dir>` downloads every artifact, one folder each: `unit-1` to `unit-5` (each shard's log), `e2e` (its log, and Playwright's traces and report on a failure), `seed-<p0-1>-shift-<n>` (one seed at one shift: its result file `shift-<n>/three-years-<seed>.json` and its log), `sweep` (the sweep's verdict, `verdict.md` and `verdict.json`, with every seed's result file, and the paired comparisons `drift.md`/`drift.json` and, with `base`, `paired.md`/`paired.json`), `instrument-shift-<n>` (one instrument sample: its rows, `wildlife-year-shift-<n>.json`, and log), `instrument` (the verdict, `verdict.md` and `verdict.json`, with every sample's result file), `year-one-shifts-<n>` (one job's four `year_one` timelines: `year-one-shift-<shift>.json` each, and the log), `year-one` (the verdict and every timeline's file), `defence-<seed>-watch-<n>` (one `defence_year` seed at one cadence: its row and log), `defence` (the verdict and every row), `three_years_main`, or the scenario's id. `-n <name>` downloads one.
   - For the sweep, read the verdict job (`sweep-verdict`): its summary on the run's page has each sweep's row (alive at year 1, peril-0 grown, peril-0 with need deaths, living, deaths, extinct, need deaths), the pooled row, the reference, the bounds and the verdict, each seed's figures by shift, and the rows to commit when the change is accepted.
6. **Read the outcome correctly.**
   - `ci.yml` passes only when all seven jobs pass. The test count is the sum of the five shards' `Tests` lines.
   - A sweep seed job fails when the seed breaks one of its own assertions (an invariant, a witness) or produces no result file, never on the set rule: one sweep is not judged. The verdict job fails when the pooled set rule or a bound breaks, or when a seed has no result at a shift. So a run can show a failed seed job while the verdict passes: read the verdict before deciding. A verdict over shifts other than `0,50,100,150` prints its table and fails.
   - Each Measure job checks that it ran at least one test, so a filter that matches nothing fails instead of passing empty.
   - For `defence_seeds`, read the verdict job (`defence-verdict`): its summary has each cadence's count of seeds that turned every announced raid back and of seeds where a soldier killed, their means against the set rules, and each seed's raid by cadence. A seed job fails only on its own script (a refused command); the verdict fails when a mean is under its rule or a seed has no row at a cadence. The `defence` artifact holds `verdict.md`, `verdict.json` and every row.
   - For the instrument, read the verdict job (`instrument-verdict`): its summary on the run's page has each shift's row, the pooled row, the reference, the bounds and the verdict, and the rows to commit when the change is accepted. A sample job fails only on an invariant of its own (the accounting, the opening's setup), never on a bound: one sample is not judged. A verdict over shifts other than `0` to `7` prints its table and fails.
   - For `year_one`, read the verdict job (`year-one-verdict`): its summary has each timeline's population, dwarf deaths with their causes and days, admissions, infections and world hash, the means, the bounds and the verdict (testing-strategy.md § The long scenarios). A shift job fails when a timeline breaks one of its rules (a caravan window, a wave, an invariant, a hunger death); the verdict fails when the mean deaths or one cause's mean is over its bound, or a shift has no result.
   - Artifacts are kept for 14 days (the verdicts for 30). Copy any figure a report or commit needs into the commit or `reports/data/`.

**Your own probe.** A probe or journal that writes files can run the same way. Commit it on your branch, then run it as a scenario, or add a step to `measure.yml` on your branch. Files a Measure job writes under `out/` become its artifact. Do not commit `reports/screenshots`.

**Comparing two states.** Run the workflow once per branch or commit, wait for both, and compare the two results. For two sweeps, pair them (§ Pairing two sweeps).

### Pairing two sweeps

`scripts/sweep-compare.mjs` (T-819) pairs two twenty-seed sweeps by seed and shift and prints what testing-strategy.md § Judging a change by its paired seed-shifts judges by. The maths is `scripts/lib/sweep-pairs.mjs`, tested by `test/unit/sweep-pairs.test.ts` on fixture sweeps (`test/fixtures/sweep-pairs/`: T-814's two, T-849's master and placebo, and two of T-867's placebos). A noise raised to the placebo floor (`PLACEBO_FLOOR`, testing-strategy.md § Judging a change by its paired seed-shifts) is printed `(± n, floor)`.

```
npm run sweep:compare -- <base> <change>                 # e.g. 45911220303 46103268570 (9a13599a, then 7f37335f)
npm run sweep:compare -- reference <run id>              # a sweep's distance from master's drift reference
npm run sweep:compare -- <base> <change> --top 12 --md paired.md --json paired.json
npm run sweep:compare -- --set-reference <run id> --note "<why>"   # renew the drift reference, by decision only
```

Each side is a Measure run id (its `sweep` artifact is downloaded with `gh` once, into `.vite/sweep-runs/<id>`; a run with no `sweep` artifact is read from its `seed-*` ones), a directory holding `shift-<n>/three-years-<seed>.json` files at any depth (a downloaded `sweep` artifact, or `gh run download <id>` of a whole run) or a `verdict.json`, a JSON file of either kind, or `reference` ([`reports/data/sweep-drift-reference.json`](../../reports/data/sweep-drift-reference.json)). Only seed-shifts both sides hold are paired; the rest are named. From a `verdict.json` alone a timeline counts as moved only when its year-1 or year-3 figures did, since the file holds no wealth or meals.

It prints one table, a row for each shift (sums over the seeds), each peril and the pool (means over the shifts): timelines moved, deaths up / down / equal, deaths base → change, the paired deaths with its noise, the same for the living. Then the paired verdict (`pass`, `trace` or `cost`, with each figure in noises), and the largest movers by their change in deaths. It exits 0 whatever the verdict, and 1 on an input it cannot read. The `sweep` suite runs it in its verdict job, as a step that never fails the job: always against the reference (`drift.md`), and against `base` when given (`paired.md`); both go into the run's summary under the verdict. A sweep already run is paired again for nothing: `npm run sweep:compare` locally, or `-f rejudge=<run id> -f base=<run id>`, one job of about two minutes.

## Content authoring loop

1. Edit the Markdown table in `docs/03-content`.
2. Run `export-tables.mjs` (or edit the JSON by hand, keeping field names identical).
3. Run `content:check`; fix any dangling id, and add the line it asks for in `03-content/row-order.md` for a new row.
4. Run the scenario tests touched by the table (the runner maps table names to scenario ids).

## Debug and replay

- `F12` debug panel in the game.
- A season's command log can be exported from the debug panel and replayed headless: `node scripts/replay.mjs <save> <log>` prints world hashes per 100 ticks for bisecting divergence.

## Screenshots

A picture of a game needs no browser. The compositor fills the cell buffer as it does for the canvas; each cell's glyph is stamped as its 8 × 8 mask in the cell's foreground over its background, at a whole scale (a cell is `8 × scale` pixels), and written as a PNG with Node's `zlib` (indexed colour when the picture has at most 256 colours, as a cell picture nearly always has). The masks are read from the bundled font's outlines (`src/render/font-masks.ts`), a design pixel on when its centre is inside the glyph; for the bundled font they are the masks the browser's atlas reads off its canvas. The code is `src/app/screenshot.ts`.

- **From a save:** `node scripts/screenshot.mjs <save> [--z N] [--at X,Y] [--size WxH] [--scale N] [--steps N] [--out file.png]` (also `npm run screenshot -- …`) draws the map of the save, centred on the tile `--at` (the wagon by default) on level `--z` (the wagon's), `--size` tiles (48 × 24), at `--scale` (2), after `--steps` ticks of play. With `--screen` the save is loaded paused into a whole game on a 1280 × 800 window (80 × 50 cells; `--window WxH` another size in CSS px) instead, so the sidebar, the log and the status bar are drawn too: `--keys z,S-a` presses keys in order (`S-` holds Shift and `C-` holds Ctrl, in either order: `C-↑`, `C-S-↓`; a key is spelled as the keymap spells it, `Esc` or `↓`, or by its DOM name, `Escape` or `ArrowDown`, and an unknown key name stops the script with exit code 2, naming it), `--click X,Y` left-clicks a map tile after them at its point in the display mode's view (the cell's centre in glyph mode, the diamond's centre in graphics mode; a tile out of view, or under the minimap or the level gauge, is centred on first; repeatable), `--crop C,R,W,H` keeps a rectangle of the screen's cells (repeated, the rectangles are stacked top to bottom, so a corner of the map can sit over the log), and the log holds what happened in the `--steps` ticks. Hints are off unless `--hints` is given: a save without its `ui` section would raise every first-time hint into the log, over what happened. The default output is `out/screenshots/<save name>.png`.
- **In graphics mode:** `--display graphics` draws the graphical mode (23 § Graphical mode) instead. The map picture is the iso renderer's draw list executed by the raster backend (`render/iso/backend-raster.ts`), with Reduced motion and no marks, pixel for pixel what the picture goldens draw: centred on `--at` on level `--z`, turned `--turn` quarters clockwise (0 to 3, default 0), at `--zoom` (1 to 4, default 2), `--size` pixels (960 × 600 by default; `--scale` is unused). With `--screen` the whole game is drawn in graphics mode on a raster canvas (`src/app/raster-canvas.ts`, an RGBA buffer with the opacity and the clips the map painter's canvas backend sets, a path of several rectangles clipping to all of them together as a canvas does, its text the font's design bitmaps), so the map with its cursor and marks, the minimap, the sidebar's panels, the log and the status bar are the game's own; `--crop` keeps rectangles of its cells at the game's cell size (16 px at 1280 × 800 and at `--window 1920x1080`, 24 px at `--window 2560x1440`), and with neither `--crop` nor `--size` the picture is the whole canvas, the pixels past the last cell too. A key that changes the level or turns the camera holds the old view's picture while the new view's layers are built over the next frames (23 § Graphical mode › Performance; the browser draws every frame, so there it shows for a frame or so), so the tool draws the game frame after frame, at most `SCREEN_SETTLE_FRAMES` (240), until the map has drawn its view whole (`Game.mapSettled`): after the keys when a click follows (a click picks a creature from the picture last drawn), after a click's centring, and before the picture.
- **From a test:** `snapshot(game, name, view?)` (`test/scenarios/snapshot.ts`) writes `out/screenshots/<name>.png`: the map as the fortress screen draws it with the sidebar shut, centred on `view.x, view.y` (the wagon) on `view.z`, `view.cols × view.rows` tiles (48 × 24) at `view.scale` (2). It writes only when the environment has `SNAPSHOTS=1` and otherwise returns at once; it only reads the world, so a run's world hashes are the same with it and without. Called from an event listener (`world.onEvents`) it shows a moment as the screen would after that tick. `pp_runecraft` takes its moments this way: the glow plot at its first harvest, the apprentice's first session at the rune circle, and its first three emberbolts.
- **On GitHub:** `gh workflow run measure.yml --ref <branch> -f suite=scenario -f scenario=pp_runecraft -f snapshots=true` runs a scenario with `SNAPSHOTS=1`; the pictures come back in the job's artifact under `out/screenshots/`.

A map picture draws no firebloom flash (the compositor learns of a bloom from the events the game passes it) and no look cursor; a `--screen` picture draws both, as the game does.

## Clips

A clip is the graphical map as an animated PNG (APNG), for the daily page: a save played some ticks, the map drawn every few ticks at a camera with motion, and the frames written by a small encoder of our own over Node's `zlib`. The code is `src/app/record.ts` (the frames), `src/app/apng.ts` (the encoder) and `src/app/clip-scenes.ts` (the scenes); the script is `scripts/record.mjs`.

- **Frames.** The save is loaded headless as `screenshot.mjs --display graphics` loads it. One iso renderer draws every frame through the raster backend, so its presentation memory (tweens, casts, blows, missiles, stains) carries from frame to frame; it hears the game's events as the game's map painter does, and the presentation clock is the clip's own, `1000 / fps` ms a frame. `--every K` ticks a frame at `--fps F` plays the game at `K × F / 20` times normal speed (`--every 2 --fps 10` is normal speed).
- **Small files.** The clip is first brought down to 255 colours by a median cut over all its frames (`--colors`, 0 keeps every colour), so it is written with a palette (`PLTE`); the palette's spare entry is clear (`tRNS`). Each frame after the first stores only the rectangle of pixels that changed from the frame before (`fcTL` offsets, dispose op none); within it the unchanged pixels are written clear and the frame is blended over, so only what moved costs bytes (a clip of 256 colours blends as source, and one of more is RGB). A frame like the one before is folded into its delay. Rows take the smaller of no filter and each row's filter of least sum, deflated at level 9. Six to eight seconds at 480 × 300 come to 150 to 450 KB.
- **Scenes.** What a fixture lacks is set down by `--scene`, as the picture goldens set it down: `raid` (`raidAtWagon`, a goblin raid of six by the wagon), `hexers` (the same raid with three hexers and their wands), `raising` (a raid of eight with a bone-caller, one of its warriors and the dwarf nearest it struck dead at tick 4 for it to raise), `storm` (the weather held at `storm`, lightning struck on the trees nearest the centre every 24 ticks), `fire` (the weather held `clear`, the burnable tile nearest the centre set alight), `snow` (the weather held at `snow`, four hours fallen before the first frame), `caravan` (the next caravan's arrival brought to now and the game played until one of its members is within 9 tiles of the centre, so give the depot as `--center`), `flood` (three full water sources poured on the floor nearest the centre), `dig` (every natural wall within 5 tiles of the centre on its level designated to dig, every tree to fell), `sulk` (the four dwarves nearest the centre a day short of a sulk, the fourth of them the nearest dwarf who breaks something when none of the four would, the clip starting 40 ticks before the day's turn, when they sulk), `funeral` (the alert calm, a stone coffin built in a tomb near the centre, and at tick 10 the dwarf nearest the centre struck dead, for a dwarf to carry to the coffin), `blast` (a hostile charge of three kegs on the natural wall nearest the centre, laid lit at tick 30 so it blows then), `ward` (the `hexers` raid, and a squad of the four dwarves nearest the centre at no need errand stationed on it with one holding a quartz staff, its rune full and its runecraft high, to ward the squad), `trade` (the `caravan` scene, the six loose items nearest the centre sent to the depot and the trade opened as soon as it can be, so give the depot as `--center`), `idea` (a master smith's idea offered by the forge nearest the centre, 120 ticks before the day's turn: the mark over its head, the yes at tick 80, all it takes laid by the forge and the work begun at the day's turn, and after 160 ticks of it the finished piece; its squads are disbanded, or a soldier would take the axe at once; needs a forge, as `played-halls` has). `--skip N` plays N ticks before the scene, to choose the hour.
- **The command:** `node scripts/record.mjs (--save FILE | --fixture NAME) [--scene S] [--skip N] [--ticks N] [--every K] [--fps F] [--zoom 1|2|3|4] [--turn N] [--spin K] [--center X,Y,Z | --follow C] [--size WxH] [--colors N] [--stills K] [--out file.png] [--keep save.deepholm]`. Defaults: 80 ticks, a frame every 2, 10 fps, zoom 1, turn 0, centred on the wagon, 480 × 300 px, `out/clips/<save name>.png`. `--follow` keeps the camera on a creature (an entity id, part of a name, or a species id); `--spin K` turns the camera a quarter every K frames; `--stills K` also writes every Kth frame as a PNG under `<out>-frames/`, to look at; `--keep` also saves the game as it stands after the last frame, for `screenshot.mjs --screen` to show the whole screen of that moment. The page shows a clip at twice its size with CSS `image-rendering: pixelated`.

```
node scripts/record.mjs --fixture played-fortress --skip 770 --scene raid --center 47,87,27 --zoom 2 --turn 1 --size 560x280 --ticks 180 --every 3 --fps 10 --out out/daily-clips/raid.png
```
