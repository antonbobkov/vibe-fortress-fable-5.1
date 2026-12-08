# T-928 — Design a graphical mode beside the glyphs

**Closed:** 2026-12-07, in 92b5793d.

**Source:** the owner, 2026-12-07 ("okay, I'm sold. Develop a graphical mode (alongside original ascii mode) with graphical UI and graphics for everything in game."), after T-920's graphical UI mock and T-921's isometric demo · **Size:** L · **Needs:** — · **Status:** done in this commit

## What the owner chose

- **The map**: the plain cut in the steep diagonal projection of T-921's demo: a 45° diagonal camera, a 32 × 24 floor diamond, a level 10 px tall. Everything above the level in view is gone, with no fade; what lies below shows wherever the space above is open, with no fog. The wheel steps levels, `Ctrl` + wheel zooms, a drag pans, and the camera turns by quarters.
- **The art**: the demo's "classic" code-drawn pixel art: lit tops and shaded sides, material colours from the content.
- **The interface**: T-920's graphical UI mock: dark carved stone, iron frames, brass accents, portraits hashed from names, need bars, icons, cards and a notifications feed.
- **ASCII stays**: the glyph mode stays, and the player picks the mode in a setting.

## What this task decided

The rules are in the spec; this lists the choices behind them.

1. **Two modes over one presentation** ([graphical-mode.md](../../01-architecture/graphical-mode.md)). Both modes read the same readers. What a tile shows is decided once, in `render/scene/`, and drawn twice. The graphical map is a `MapPainter` that paints the map rectangle in pixels. The rest of the screen keeps its cell grid, so the panels, keys, hit regions and tooltips are shared. Nothing under `core/`, `systems/` or `content/` changes, and no content table gains a column.
2. **The map hole.** In graphics mode the compositor leaves the map rectangle as hole cells. Anything the interface writes over the map (a tooltip, the tutorial's box, a dialog) replaces holes and is drawn over the picture.
3. **The camera stays the saved glyph camera.** The graphics camera is centred on the glyph view's centre and writes `camX`/`camY` back as it moves. The turn resets on load, and the graphics zoom is a preference. Nothing new goes into a fortress save, so there is no save-format change.
4. **The cut** (23 › The cut). The view's level is drawn whole. Below it, a top or side face is drawn only where the columns above it are see-through up to the view's level, down to `ISO_LEVELS_BELOW`. Solid rock on the view's level shows the dark hatched cut top. There is no fog, and the glyph mode's lighting steps apply.
5. **Draw order and occlusion.** Levels are drawn bottom to top, and tiles by `u + v`, then in the order within a tile from the demo. Static pictures are cached in layers. Moving pictures are drawn after them, and the blocks, buildings and trees on the three tiles in front are drawn again over them, so occlusion is right without a full sort.
6. **Picking always answers the view's level**, as glyph mode does. A wall's top is tested before the floor in front of it. A click on a creature's picture is a click on its tile, even where the picture stands over the tile behind.
7. **Sprites are keyed by content id, materials are tints, and the glyph is the last fallback.** The chains are: creature → body plan → glyph; item → category → generic → glyph; building → function tag → glyph; plant → kind → glyph. New content shows at once, and no content table carries a sprite field. The art is code in `render/sprites/art/`, one file per batch. A key defined twice fails the build, and the shared keys of each chain belong to the map layer tasks' base files.
8. **Creatures.** Facing comes from the last step. The animations are idle, walk, attack, hurt, asleep and lying. State shows as a ring in the state colour plus a shape (a limp, a `z`), so it is never shown by colour alone. Up to three creatures on a tile are drawn side by side. After a step a creature slides for `ISO_STEP_TWEEN_MS`, which is presentation only; picking and panels use its tile.
9. **Draw lists with two backends.** The canvas backend draws in the browser. The raster backend draws into an RGBA buffer in Node, which gives picture goldens and screenshots without a canvas dependency.
10. **The interface takes the mock's cheap route** (D-256, pending). The cell layout, words and keys stay. Widgets record UI marks beside their cells, and the graphical painter draws each mark as graphics. A panel may lay out differently in graphics mode but never drops a fact or an action. Text stays the bundled pixel font, so nothing moves. The mock's floating dialogs and its system fonts are not adopted.
11. **Keys.** The turn keys are `Ctrl+←` and `Ctrl+→`, not the demo's `Q` and `E` (D-254, pending): `e` opens Mood and `q` is Designate's cut-ice key, and the keymap refuses a map key that a panel's letter has. `F6` switches the display. In graphics mode a left drag with no tool pans, as in the demo, and `Shift` + left drag selects in both modes (D-255, pending). The arrows move the map cursor along the diamond's edges, each arrow turned 45° clockwise, so every tile can be reached.
12. **The default stays glyphs** until the parity audit (D-257, pending, the owner's call).
13. **Gates.** The graphical mode is presentation only, so no task in the plan needs a sweep. Every task keeps glyph mode byte-identical (the render goldens and the world hashes), and adds unit tests, picture goldens or e2e in graphics mode.

## Spec edits

- [vision.md](../../00-vision/vision.md) § One paragraph, § 4 (now "ASCII with character, and pictures that read as clearly", with glyphs first-class and the "no sprites" line replaced) and § Who it is for.
- [scope.md](../../00-vision/scope.md): a row for the graphical mode, and a design foundation.
- [23-rendering.md](../../02-systems/23-rendering.md): Purpose, Concepts, the new § Graphical mode (the mode, projection, camera, the cut, draw order, scene, terrain, fluids, buildings, items, plants, creatures, effects, overlays, cursor and marks, picking, keyboard and mouse, the sprite atlas, performance, save and determinism), State, the tuning constants `ISO_*` and `SPRITE_*`, and Extension points.
- [24-ui-and-input.md](../../02-systems/24-ui-and-input.md): Purpose, the mouse drag rule, the Settings list, the new § Graphical interface (switching, marks, graphical layouts, portraits, status bar and log, the alert moment, minimap and level gauge, the outside screens, keyboard parity), Accessibility, and `GUI_FEED_SECONDS` and `GUI_FEED_CARDS`.
- [graphical-mode.md](../../01-architecture/graphical-mode.md) (new), plus [architecture-overview.md](../../01-architecture/architecture-overview.md), [tech-stack.md](../../01-architecture/tech-stack.md), [performance-budget.md](../../01-architecture/performance-budget.md) (the graphics budget, all *unmeasured*), [extension-guide.md](../../01-architecture/extension-guide.md) (adding art) and the docs index.
- [decisions.md](../../decisions.md): D-254 to D-257, pending.

Since the WIP commit, the spec sets `ISO_AUTO_MIN_TILES` to 20 (T-930's file says 24, and its rule takes the spec's value). It also adds `ISO_LAYER_REDRAWS_PER_FRAME` (T-935's) and `CellPointer`'s pixel (T-936's). None of these changes a foundation task's files.

## The plan

41 tasks in five phases: the six foundation tasks (numbered T-929 to T-934 by the orchestrator) and 35 `T-NEW` files. Sizes: S under an hour, M one to a few hours (counted as 3), L most of a day (counted as 7).

| Phase | Tasks | Hours |
|---|---|---:|
| 1 Foundation | T-929 graphics-mode-setting (M), T-930 iso-projection-camera (M), T-931 sprite-atlas-core (L), T-932 scene-layers (L), T-933 map-marks-seam (M), T-934 ui-marks (M) | 26 |
| 2 The map in the game | iso-terrain-renderer (L), iso-in-game (L), iso-marks (M) | 17 |
| 3 Map content | iso-fluids-fire-weather (M), iso-buildings (L), iso-items (M), iso-plants (M), iso-creatures (L), iso-effects (M), iso-overlays (M) | 29 |
| 3b Art | art-tiles (M), art-workshops (L), art-furniture (M), art-items-gear (M), art-items-goods (M), art-creatures-quadruped (L), art-creatures-humanoid (L), art-creatures-other (M), art-gear-layers (L), art-plants (M), art-effects (M), art-ui-icons (M) | 52 |
| 4 Graphical interface | gui-painter-theme (L), gui-status-log-feed, gui-portraits-units, gui-creature-view, gui-workshop-stockpile, gui-alert-moment, gui-minimap-gauge, gui-menus-dialogs, gui-world-map-embark, gui-panels-rest (all M) | 34 |
| 5 Tests and parity | iso-goldens-e2e (M), iso-frame-budget (M), graphics-parity-audit (M) | 9 |
| | **41** | **≈ 167 (about 21 agent-days)** |

### What can run together

- **Now:** T-929 to T-934. They own disjoint files. T-929 and T-932 both touch `compositor.ts` in separate places.
- **When T-931 merges** (T-930 too for those that draw in the basis), the ten art batches that need nothing else can run: workshops, furniture, items-gear, items-goods, the three creature batches, plants, effects and ui-icons. Each owns one file under `render/sprites/art/`. art-gear-layers follows art-creatures-humanoid.
- **When T-929 and T-934 merge:** gui-painter-theme, and after it the nine gui tasks. Each owns its own screens and panels. gui-alert-moment also adds one function to `layers/creatures.ts`, after iso-creatures.
- **When T-929 to T-932 merge:** iso-terrain-renderer. It creates every `render/iso/layers/*.ts` file as a stub, so after it these run in parallel, one layer file each: iso-in-game, the seven content layers (iso-effects after iso-creatures), iso-marks (after iso-in-game) and art-tiles.
- **Shared files to merge in turn:** `src/app/game.ts` (T-929, iso-in-game, iso-marks, gui-painter-theme), `docs/03-content/ui-keymap-and-screens.md` and the strings (T-929's `F6`, iso-in-game's turn keys and Graphics zoom row, gui-minimap-gauge's Minimap row), and `src/ui/constants.ts` (T-929, gui-status-log-feed).

## Done

The spec, the architecture note, the decision rows and the 41 task files are written. No game code changed.

## Decided at merge

- D-254 (turn keys Ctrl+left and Ctrl+right), D-255 (in graphics mode a bare left drag pans, Shift + drag selects) and D-256 (the cheap UI route) were accepted by the orchestrator on 2026-12-07 under the owner's standing rule to decide without asking; their rows are deleted from decisions.md, their rules being written in 23 and 24. D-257 (glyphs the default until the parity audit) stays pending: the default is the owner's call at T-969.
