# Isometric mock

What Deepholm could look like drawn in 2:1 isometric pixel art instead of one z-level of glyphs. Every picture is drawn from **real game state**. The three-year script's fortress (`three-years-p2-3`, peril 2) is played headless as the sweep plays it, to day 118 and on into the raid of day 119. Only the watchtower is added afterwards, by direct setup (see below).

All graphics are drawn by code, pixel by pixel, into RGBA buffers:
- blocks;
- floors, ramps and stairs;
- trees;
- furniture and workshops;
- items;
- creature sprites.

They are written with the repository's own PNG encoder (`encodePng` in `src/app/screenshot.ts`). There is no image library, no tileset and no new dependency. Colours come from the content: each material's colour, each plant's and each creature's. Captions use the game's bundled 8 × 8 font.

## The pictures

| File | What it shows |
|---|---|
| [`01-surface.png`](01-surface.png) | The whole 48 × 48 map on day 119. You can see the brook, the gate's walls and doors, the workshops above ground, the wagon and the depot. The watchtower stands west of the gate. The box sides are cut faces showing the soil and stone strata. |
| [`01b-surface-turned.png`](01b-surface-turned.png) | The same map with the camera turned 180°. |
| [`01c-gate-and-tower.png`](01c-gate-and-tower.png) | The gate and the tower, close (2×). |
| [`02-cutaway-halls.png`](02-cutaway-halls.png) | A cutaway at level 26, the hall level (2×). Everything above it is taken off. The levels above come back as ghosts: the tower, the gate's walls, what was dug, and the stairs up as dashed amber lines. |
| [`03-section.png`](03-section.png) | A section through the gate stair (2×), cut on the stair's row and column. The stair runs from the gate six levels down to the halls, with dwarves on it. The surface, the tower, the halls and the strata are seen at once. |
| [`03b-exploded-levels.png`](03b-exploded-levels.png) | An exploded view. The surface sits above dug levels 26 (halls and bedrooms), 25 (forges, smelters, kitchen and stock), 24 (an ore mine) and 23 (the deep shaft). Dashed lines join the stairs from level to level. |
| [`04-raid.png`](04-raid.png) | Day 120: the raid of ten that the script meets at the gate, as it happened in the game. The raiders are on the surface and the fortress is sheltered below (2×). The camera is turned 90°. |

**Towers.** A built structure stacks one block per level. The tower is five storeys of built walls with an arrow slit in each face of each storey. It has a built floor on every storey, a stair through all of them, a door at the foot and battlements on top. It reads as a tower because each level adds `ZH` pixels of height. The section and the cutaway show what is inside: bunks, a mess table, a weapon rack and barrels on their own storeys. In the cutaway the tower shows as a ghost, with its stair as a dashed line.

**Multi-level rooms.** Three views show them, each in its own way:
- **The cutaway** takes off everything above one level. You see that level's rooms, and the levels above as ghosts.
- **The section** cuts the box down through one row and one column, so the rooms show as cavities at their true depths.
- **The exploded view** pulls the levels apart, so every level's rooms show whole at once.

## Art styles

Every view above except the turned surface (`01b`) is also drawn in five more art styles, in [`styles/`](styles/). Each style keeps the same scene, camera, framing and caption as the classic picture, and changes only how it is drawn, so the pictures compare one to one. The files are named `<style>-<view>.png`, for example `lantern-02-cutaway-halls.png`. Each picture names its style in its title band.

Two sheets put one view in all six styles side by side:
- [`00-compare-gate-and-tower.png`](styles/00-compare-gate-and-tower.png);
- [`00-compare-cutaway-halls.png`](styles/00-compare-cutaway-halls.png).

| Style | Files | How it is drawn |
|---|---|---|
| Lantern-lit | `lantern-*` | Night above and dark below. Each pixel's colour is multiplied by the light that reaches its surface: moonlight outdoors, a faint glow underground and on cut faces, and the fortress's own fires and lamps (hearths, forges, furnaces, kitchens, candles, lanterns). Each light reaches only the tiles of its level that no wall hides from it, and fades with distance. A halo is drawn where the light itself can be seen. |
| Painterly | `painterly-*` | Drawn at twice the size, warmed, then painted with a Kuwahara filter (each pixel takes the calmest quadrant round it, which turns texture into strokes and keeps edges). Diagonal brush grain, warm light from the upper left, soft ragged edges, then shrunk back to size. |
| Retro 16 colours | `retro16-*` | Shrunk to half size, smoothed, and dithered with a 4 × 4 ordered pattern between the best pair of sixteen fixed colours. Shown as chunky 2 × 2 pixels at base size. |
| Flat low-poly | `lowpoly-*` | Flat shading: one colour per face, no texture. Trees, creatures, shrubs and crops are built from boxes. Muted pastels with a thin dark line wherever colour or depth changes. Drawn at twice the size and shrunk, for smooth edges. |
| Blueprint | `blueprint-*` | The same flat drawing redrawn as white line work on navy. Tops are plain, the two side faces are hatched each their own way, and cut faces are cross-hatched. A drafting grid covers the empty paper. The rooms, stockpiles and workshops of the level in view are named from the game's zones and buildings. |

The styles read each pixel's surface point, which the renderer records as it draws (`Raster.pos`). The lighting, the line work and the labels come from that, not from guessing at colours.

## Interactive demo

[`interactive/index.html`](interactive/index.html) is one self-contained page of about 1.5 MB. It needs no network and no libraries. It holds:
- the scene;
- a recorded day;
- the battle script;
- the sprite atlas;
- the viewer.

**One view: the cut in the steep projection.** This is the configuration the owner kept.
- **The cut.** Every tile above the current level is gone, with no fade or ghosts. What is below shows wherever the space above it is open.
- **The steep diagonal.** The classic 45-degree camera, pitched up: a 32 × 24 diamond and 10-pixel levels, so walls hide little of the tiles behind them.
- Blocks, floors, ramps, stairs and doors take the short level. Furniture, items, plants and creatures take their true height at that pitch (15 pixels), so they stand upright.
- The page opens at the surface. The exploded view, the classic isometric and the steeper variant were tried in earlier versions and dropped.

**What it shows.** The scene is the raid save (day 120 of `three-years-p2-3`) plus the watchtower. The game was stepped on for 1,440 ticks, and every creature's tile was kept every 3 ticks. The page loops the recording.

The mock adds things the game did not play:
- **A battle.**
  - On the tower's battlements: crossbowmen and a wizard. At the north door: three soldiers in helm and mail, with shields and spears or axes.
  - From the north edge: a war band of warriors with swords and shields, archers, a hexer, a gloam captain in helm and mail with a great axe, and a troll.
  - Bolts, arrows and spells fly (fireball, chain lightning, frost bolt, magic missiles, hexes); hits flash, and the fallen lie in blood.
- **A showcase of the new art**, placed by direct setup:
  - beside the tower: an archery target, a beehive, a rune circle, a drying rack, a cage, a lever, spike traps and a nest box;
  - south of the tower: a row of 32 items drawn by their rows;
  - south-east of the tower: pumpkin and barley at each growth stage;
  - in the woods: a bear, a boar and a wolf;
  - in the ore mine two levels under the halls: a giant cave spider.
- **A bird** circling, with its shadow, and decorations placed by hash.

The footer gives the art's coverage of the content tables. [`ASSETS.md`](ASSETS.md) is the full inventory: what a graphical game needs and what the mock draws.

**Controls.**
- The mouse wheel steps the level; Ctrl+wheel or a pinch zooms; drag pans.
- `Q` and `E` turn the camera; `[` `]` or `PgUp` `PgDn` change the level.
- Space plays or pauses, and `R` resets the view.
- Hover or tap a tile to see what is on it.

**How it is built.**
```
ISO_DEMO=1 ISO_SHEETS=<dir> npx vitest run -c vitest.perf.config.ts test/perf/t921_isometric_mock.test.ts
```
This draws from the cached saves in about 10 seconds. `ISO_SHEETS` also writes a creature lineup sheet, a buildings-and-items sheet and `coverage.json`.

The code is in `test/mockups/isometric/interactive/`:
- `export.ts` exports the tiles and records the movement.
- `battle.ts` scripts the battle.
- `showcase.ts` places the new art.
- `atlas.ts` draws every sprite once with the classic code.
- `sheets.ts` draws the sheets.
- `viewer.js` is the page's script, and `build.ts` writes the page.

The new art is in `assets.ts`, and the coverage count is in `coverage.ts`.

## How it is drawn

**Projection.** World tiles are turned by the camera (0, 90, 180 or 270°) into view coordinates `(u, v)`. A point projects to:

```
sx = ox + (u - v) * 16
sy = oy + (u + v) * 8 - (z - zRef) * ZH      (ZH = 20)
```

A tile's top is a 32 × 16 diamond, and a level is 20 pixels tall. The viewer looks from +u, +v and +z, so a block shows three faces:
- the top, at full light;
- the +v face, lower left, at 0.8;
- the +u face, lower right, at 0.6.

Each face is filled by inverting the projection per pixel. Faces never overlap and their edges fall on whole pixels. Everything is built from this one primitive, an axis-aligned box, with a shader per face. The only exceptions are the creature sprites (small templates) and the tree crowns (dithered blobs).

**Draw order.** Every drawable gets the key `u + v + z` of the cell it stands in. For unit cells, two cells that can hide each other always have different keys, so painting in ascending key order is correct. Within a cell, things paint in this order:
1. the floor;
2. water;
3. the zone border;
4. items;
5. the building;
6. the creatures.

A tree reaches into the level above, so it takes its top cell's key and paints before that key's blocks. A block is skipped when its top, +u and +v neighbours are all solid blocks inside the view.

**Cutaway rules.**
- The view is a box: tiles `x0…x1`, `y0…y1` and levels `zMin…zMax`.
- A block face whose neighbour is solid but lies outside the box is a **cut face**. A cut on a box side keeps the rock's colour, darkened and hatched, so the strata show. A cut top is one dark hatched plane, faintly tinted by its rock, so the cut reads as a single level.
- A rock top under a floor that was cut away is also a cut, since that floor belongs to the level above.
- **Fog:** levels below the focus level are mixed toward a dark fog, by 0.7 per level.
- **Ghosts:** from `zMax + 1` up to `ghostTo`, only what was built, dug or placed is drawn: constructions, buildings, stairs, dug floors and creatures. They are drawn into a separate buffer and laid over the picture at 28% with a bright 1-pixel outline. Each stair above the cut gets a dashed amber line up its shaft.

## Reading depth

The player reads depth through:
- **The cut plane.** All solid rock at the current level is one dark hatched surface. What is open at that level (rooms, corridors, stairs) is lit and stands out.
- **Walls with height.** The walls of a room rise one level above its floor, with lit tops and shaded sides. Floors get a contact shadow along the walls behind them.
- **Fog** below, **ghosts** above, **dashed stair lines** between levels, and **outlines** on ghosts and sprites.
- **Turning the camera** by 90° to see behind a tower or a hill.

## Running it

```
ISO_MOCK=1 npx vitest run -c vitest.perf.config.ts test/perf/t921_isometric_mock.test.ts
```

The first run plays the fortress, which takes about 3½ minutes. It caches the two saves in `out/iso/`, and later runs draw from the cache in about a minute for all six styles. Set `ISO_FRESH=1` to play again. Set `ISO_LOOKS=classic,lantern,…` to draw only some styles; the sheets are rewritten only when more than one style is drawn, so run all styles before committing. Set `ISO_COPY=<dir>` to copy the PNGs to that directory as well.

The code is in `test/mockups/isometric/`:

| File | What it does |
|---|---|
| `scene.ts` | Plays the fortress, caches the saves, raises the tower |
| `world-model.ts` | Reads the game, tile by tile |
| `iso.ts` | Projection and the box primitive |
| `render.ts` | Order, culling, cuts, fog and ghosts |
| `sprites.ts` | Creatures, plants, items, furniture and workshops |
| `raster.ts` | The pixel buffer |
| `text.ts` | Captions |
| `styles.ts` | The art styles, and the 256-colour reduction that keeps the styled PNGs small |
| `flat.ts` | Box-built trees, creatures and plants for the flat styles |
| `mock.ts` | The views, drawn in every style, and the comparison sheets |

It reads the game and changes nothing in it except the loaded copies it draws.

**The tower is direct setup.** The script builds no tower. On the loaded game, `addWatchtower` writes the following to the map, as a finished construction leaves them:
- the built walls, slits, floors and stairs;
- a door, beds, a table, chairs, a weapon rack, a chest and two lanterns, placed and finished through building store 14;
- barrels, a log and a block, through the spawn API;
- two dwarves, a watchman and a cook, also through the spawn API.

Everything else in the pictures is the game's own state.

## What a real isometric mode would need

1. **A presentation-only renderer beside the glyph compositor.** It reads the same readers the mock reads: the map's grids, buildings and zones (14), items (13), creatures and plants (07). It changes nothing in `core` or the systems, as `23-rendering.md` § Extension points expects of a new renderer.
2. **Sprite atlases instead of per-pixel shaders.** The mock shades every pixel of every box each frame. A real mode would pre-render each block, floor, ramp, stair and wall-join variant, per material colour and light level, into atlases. It would draw them as textured quads with WebGL instancing, sorted by the same `u + v + z` key. The mock's shaders can generate those atlases.
3. **Chunked caching.** The map already marks chunks `dirtyRender`. A real mode would redraw only dirty chunks into cached layers, one per level per chunk, and composite them each frame. Creatures, projectiles and animation would be drawn over them.
4. **Picking and input in iso space.** A real mode needs the inverse projection from mouse to tile. Clicking would mean the top face under the cursor: the nearest drawn surface, using the key order or a small ID buffer. Designation boxes, building ghosts and zone painting would be redone on the diamond grid. Keyboard movement would follow the camera turn.
5. **Camera controls.** Turning by 90°, the cutaway level (today's z with `<` and `>`), a ghost range above it, and a toggle for the section and exploded views. Pan and zoom would snap to whole-pixel scales.
6. **Occlusion rules for play.** These are new rules the spec would have to write down:
   - fade a tall structure (like the tower) in front of the cursor or the selected dwarf;
   - outline creatures hidden behind walls;
   - keep hostiles visible through ghosts.
7. **Art direction.** Proper sprite sheets per species and per building. The mock's templates are placeholders.
8. **Animation.** Walk cycles, fluids, fire and smoke, and particles in iso space.
9. **The overlays drawn on diamonds.** Designations, the zone tints, the stockpile-usage overlay and the temperature overlay.
10. **Performance budget.** A 48 × 48 map with about 12 levels in view is about 28,000 cells. The mock draws one picture in about half a second in Node. A real mode would have to fit the frame budget in `performance-budget.md`, which is why the atlases and chunk caching above matter.
