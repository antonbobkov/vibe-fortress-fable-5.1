# 23 Rendering

**Owner:** `render/` · **Depends on:** [`../01-architecture/constants.md`](../01-architecture/constants.md), [`../01-architecture/module-interfaces.md`](../01-architecture/module-interfaces.md), [`../01-architecture/tech-stack.md`](../01-architecture/tech-stack.md), [`../01-architecture/graphical-mode.md`](../01-architecture/graphical-mode.md), [24-ui-and-input.md](24-ui-and-input.md)

## Purpose

Draw the world and the interface on one canvas, fast, in one of two display modes the player chooses: **glyphs**, one coloured glyph per thing, and **graphics**, code-drawn pixel art in a steep diagonal projection (§ Graphical mode). In both, a z-level is readable at a glance: colour for material and state, levels below showing through, and overlays that never hide what matters. Everything from § Canvas and cells to § Text cells is the glyph mode, which is also how the interface's cells are laid out in both modes.

## Concepts

- **Cell**: one screen position: `{ glyph, fg, bg }`. The whole screen is a cell grid: map viewport, sidebar, status bar and log all share it.
- **Glyph**: an index into the glyph set (CP437 plus the extras in `glyphs-and-colors.md`).
- **Palette**: named colors: 16 base colors, material colors, state colors, and tints derived by dimming.
- **Atlas**: pre-rendered glyph bitmaps for one zoom and one foreground color, cached per color.
- **Compositor**: the rules that decide each map cell's glyph and colors from readers.
- **Overlay**: an optional layer drawn over the map cells (designations, zones, fluid levels, temperature, jobs, debug).
- **Viewport**: the tile rectangle shown: `(camX, camY, z, cols, rows)`.
- **Display mode**: `glyphs` or `graphics`, the player's setting (§ Graphical mode).
- **Sprite**: a code-drawn picture of a thing, keyed by content id, with facings and animation frames; the graphical mode's counterpart of a glyph.
- **Scene**: what a tile shows, decided once for both modes: its terrain, fluid, building, top item, creatures, projectile and overlays.
- **Cut**: the graphical map's view of one level: everything above it gone, what lies below seen where the space above is open.

## Rules

### Canvas and cells

- One `<canvas>` filling the window, sized in device pixels (`devicePixelRatio` aware), CSS-sized to the window. Cell size `CELL_PX_ZOOM_1 × zoom`.
- `cols = floor(canvasWidth / cellPx)`, `rows = floor(canvasHeight / cellPx)`. If `cols < MIN_VIEW_COLS` or `rows < MIN_VIEW_ROWS`, the zoom steps down to the next available level; below the smallest zoom the canvas is scaled with CSS (blurry but complete). There the backing store keeps the full grid, `MIN_VIEW_COLS × cellPx` by `MIN_VIEW_ROWS × cellPx` device pixels, and the element is that size in CSS pixels scaled down to fit the window, so every row (the status bar, the key bar and the hover line too) is drawn; the strip of the window it leaves free shows the page background. Pointer mapping uses the same scale, so a click lands on the cell drawn under it.
- Two zooms exist. The *requested* zoom is the Zoom setting (`Auto` or a level of `ZOOM_LEVELS`); it changes only in Settings or with `Ctrl+↑` and `Ctrl+↓`. The *fitted* zoom is what the rule above gives for the present canvas; it is never written back to the setting. Every resize fits again from the requested zoom, so a window that grows back gets its cell size back.
- `Auto` asks for the largest level of 1 or more at which the grid has at least `AUTO_ZOOM_MIN_COLS` × `AUTO_ZOOM_MIN_ROWS` cells, and for 1 when no level does. A 1280 × 800 canvas gives 80 × 50 cells at zoom 1, 1920 × 1080 stays at zoom 1, 2560 × 1440 uses 1.5, 3840 × 2160 uses 2 (120 × 67 cells). `Ctrl+↑` and `Ctrl+↓` leave `Auto` for a fixed level one step from the one shown.
- Layout: status bar takes the bottom `STATUS_ROWS` (its last row is the hover line, 24 § Fortress screen layout); the log strip takes `LOG_ROWS` above it; the sidebar takes the right `SIDEBAR_COLS` when open; the map viewport is the rest.
- The frame draws every cell from the cell buffer: fill `bg` rect, then draw the glyph from the atlas for `fg`. Cells with the same `bg` in a run are filled as one rect (an optimization the renderer may apply; the result is identical).
- A frame is skipped when nothing changed: the simulation tick count, the UI state hash, the camera, and the animation phase are compared with the last frame's.

### Atlas

- The font is drawn once per zoom into an offscreen canvas per foreground color on demand (`glyphCount × cellPx²`), cached in an LRU of `ATLAS_COLOR_CACHE` colors. Glyph shapes are identical for every color: they are read from the font once per atlas and each color's sheet is written pixel by pixel from them.
- Glyphs are crisp: every atlas pixel is the color at full opacity or empty, and each glyph stays inside its own cell of the sheet. The bundled font is a bitmap design `ATLAS_FONT_DESIGN_PX` pixels square. Its shapes are read by drawing each glyph at `ATLAS_FONT_SAMPLE` times that size, where `█` fills its square exactly, and taking a design pixel as on when at least half of its sample square is covered, so no anti-aliased edge survives.
- A glyph is drawn at the largest whole multiple of the design size that fits the cell, centred at whole-pixel offsets; a cell that is not a whole multiple keeps the rest as an empty margin, and a glyph is never stretched by a fraction. The block elements, the shades and the box-drawing glyphs (U+2500 to U+259F) instead cover the whole cell, each cell pixel taking the design pixel under it, so they join their neighbours edge to edge.

### Palette

- Base 16: black, dark gray, gray, white, dark red, red, dark green, green, dark yellow (brown), yellow, dark blue, blue, dark magenta, magenta, dark cyan, cyan.
- Material colors: each material row names a color from an extended list of about 60 (`granite_gray`, `hematite_red`, `oak_brown`, `copper_orange`, `deepsilver_blue` …) defined in `glyphs-and-colors.md`.
- State colors: `dwarf_normal`, `dwarf_need`, `dwarf_wounded`, `dwarf_asleep`, `dwarf_child`, `dwarf_soldier`, `hostile`, `trader_<civ>`, water and magma ramps (4 shades each), designation tints, zone tints, `undiscovered`, `sky_day`, `sky_night`, `abyss`.
- Dimming: `dim(color, level)` multiplies RGB by `DIM_FACTOR^level` (`level` 1 or 2 for tiles below, plus night and fog steps). Computed once per color and cached.
- A colorblind-safe alternative palette swaps the reds and greens used for state to blue/orange pairs; state glyphs also differ in shape so color is never the only signal. Both palettes hold CIEDE2000 ΔE ≥ 15 for the side-by-side state pairs, including hostile/wounded dwarf and key text/alert.

### Compositor

For each viewport cell, tile `t = (camX + col, camY + row, z)`:

1. **Undiscovered**: if not `discovered(t)`: `{ ' ', undiscovered, undiscovered }`. Skip the rest, except overlays that the player placed there (a designation on an undiscovered tile is drawn as `░` in its tint over the undiscovered background).
2. **Terrain base** by kind and flags:
   - `wall`: rough `▒`, smoothed `█`, engraved `☼`-style engraved glyph (`03-content/glyphs-and-colors.md` fixes the set), `fg = material color`, `bg = black`. Constructed walls use the block glyph regardless.
   - `floor`: rough `.`, smoothed `+`, engraved engraved-floor glyph, `fg = material color`; grass → glyph `"` with `fg` grass green (cave moss: blue-green); mud → `fg` brown on a bare floor (outdoor grass draws as grass through it, below); snow → `bg` white and `fg` gray; ash → `fg` dark gray; paved → `≡`.
   - Glass (14 § Constructions): a constructed wall of glass draws the block glyph `█` in `glass_pale` (its material colour), as every constructed block wall does. A constructed glass floor draws `+` in `glass_pale` over what lies below: its background is the first level below that is not empty air (up to `LEVELS_VISIBLE_BELOW`), terrain and fluid, dimmed one step more than the look-down dims it (its background, or its glyph's colour when that background is black), so magma or water under a glass floor shows through; with nothing below in reach the floor lies on black. A skylit tile (03) is drawn as any lit tile is: `lit` changes nothing in the drawing. There is no fog of war: what lies beyond a glass wall on the view's level is drawn as any discovered tile is.
   - `ramp` `▲`, `stairs_up` `<`, `stairs_down` `>`, `stairs_updown` `X`, `fortification` `╬`, `tree` species glyph (`♣`, `♠`, `↑`), `sapling` `τ`, `shrub` `"` in species color, `boulder` `○` (`•` for a boulder of class `bone`, a boneyard's spine). A boneyard's ribs and skull are natural walls and draw the rough wall glyph; bone and ivory take their materials' colours, `bone_white` and `ivory_cream`.
   - Natural outdoor surfaces vary by tile, as a pure function of the tile's position (a hash for each tile, and a value-noise patch field of period `SURFACE_PATCH_PERIOD` so tints come in patches), with the biome's row of `regions-biomes-and-traits.md` § Biome surface: grass that is not snowed or ashen, muddy or not, draws `"`, `'` or `` ` ``, leaning toward one of the biome's grass tints by patch at half or all of `GRASS_TINT_ALPHA`, and a `flowers` share of it draws a flower `*` in one of the biome's flower colours (the test is `core/flowers.ts`, which 07 counts flowers with: 07 § Flowers); a bare natural floor draws `.`, pebbles `·` or a stone `∙`, and bare rock in a patch above `ROCK_TINT_FROM` leans toward one of the biome's rock tints (lichen, moss) at `ROCK_TINT_ALPHA` or half of it; a tree or shrub takes its species colour, a lighter shade (×`PLANT_SHADE_LIGHT`) or a darker one (`PLANT_SHADE_DARK` toward black). Saplings, crops, constructed, smoothed and engraved tiles do not vary.
   - Nothing above the level in view is drawn: a wall on it is drawn as a wall even where open ground lies on the level above, and an undiscovered tile stays undiscovered. Levels below are seen through open tiles, dimmed (owner's playtest, 2026-11-17; the earlier higher-ground drawing, which showed the surface up to three levels above as tinted plateaus, was removed as confusing).
   - `open`: look down through `open` tiles up to `LEVELS_VISIBLE_BELOW` levels; draw the first non-open tile's base cell dimmed by its depth; if the column is open all the way down that far, draw `{ ' ', -, outdoor ? sky : abyss }`. Fluids in `open` tiles below are drawn dimmed too.
3. **Fluid** on `t`: water `~` for levels 1–2, `≈` for 3–7, `fg` from the water ramp by level band, `bg` `water_bg` for levels 1–6 and `blue` at level 7; magma the same with the magma ramp, `magma_bg` and `dark_red` at level 7. Ice is a `wall`/`floor` with the `ice` material color. Mist sets the `bg` to `mist_bg`; smoke (the tiles within `SMOKE_RADIUS` of a smoky workshop while it lasts, 05 § Smoke, `materials.isSmoky`) sets it to `smoke_bg` by the same rule. A burning tile is drawn after the fluid: `^` in `yellow` on the even phase of the 1000 ms clock and `‼` in `red` on the odd one.
4. **Building** on `t`: the building's glyph and color from its type row (workshops have a 3×3 glyph pattern; the pattern cell for this tile is used), planned buildings dimmed (`text_dim`), with `bg` from the terrain. A built construction is terrain and step 4 leaves it to step 2; a planned one draws its row glyph. A workshop with no pattern draws its row glyph. A pattern takes the footprint offset turned by the building's orientation (quarter turns clockwise), and a magma variant draws it in `magma_2`. Doors: `+` closed, `/` open (drawn open while a creature is on it), locked doors in red. Bridges: `═` lowered, `▓` raised. Floodgates `╪`. Levers `/` and `\` by state. Traps: `^` in trap color (only visible to the player; hostiles' knowledge is not modeled); a ruin's armed old trap that no one owns (19 § Trap targeting, mode `anyone`, state `armed`) in `red`, as a locked door, since it springs on the fortress's dwarves too. The hearth `☼` in orange with a `bg` that pulses between `black` and `#3A1A00` on the 1000 ms clock. A ruin's wreck (14 § Wrecks) draws as its built type would, its color dimmed one level (`dim(color, 1)`), and a hearth's wreck does not pulse.
5. **Items** on `t`: the top item (highest value; corpses win over other items so the player notices them) with its row's glyph and colour: a row whose `fg` is `material` draws in its material's colour (a granite block in granite's, an iron sword in iron's), and a row that names a colour draws in that colour whatever it was made of (soap `soap_white`, a burst rune `rune_cyan`, a powder keg `charcoal_gray`, a meal, a draught), because there the material is an ingredient and tells the player nothing about what lies there; a corpse or a body part draws in `corpse_red`, a skeleton in `bone_white` and a rotten item in `rot_green` before either; if more than one item, the `bg` is blended with `gray` at `ZONE_TINT_ALPHA`. Items inside buildings (stockpile containers) show the container's glyph. A charge packed and waiting for its blast (03's `terrain.charges()`) draws over the items on its face what was packed, by its items row's glyph and colour (a powder keg `δ` in `charcoal_gray`, a cask of blasting oil `δ` in `honey_amber`, a burst rune in `rune_cyan`), with `bg` from below; the charges are indexed once per frame.
6. **Creature** on `t`. First, a tile in the 3×3 of a creature wearing a `light` piece (25 § Player-facing behavior) takes the `glow_halo` background, `glow_core` under the wearer. Then the creature (if any, topmost by priority: dwarves > hostiles > tame > wild > vermin, ties to the lowest id; a tile with several creatures cycles them in that order, one each second on the 1000 ms clock, and Reduced motion keeps the topmost): species glyph, color by state; unconscious creatures alternate with `_` each second; a creature under a `ward` effect (25 § Effects) has a `ward_cyan` background, unless the attack flash shows; stealthed hostiles are not drawn; a creature carrying an item shows the item's glyph in the inspector, not on the map.
   Creature classes are fortress dwarf, hostile (`hostile*` or `deep`), tame (`Tame` or another fortress creature), and wild; ties use the lowest id. A dwarf's state colour takes precedence in this order: wounded or unconscious, asleep, on duty, child, need, normal. Harvest uses `des_gather`. The `priority_digits` overlay is off by default and never replaces a creature glyph.
7. **Projectile** on `t`: `-`, `|`, `/`, `\` by direction, in `white`, over everything.
8. **Overlays** (each toggled in the overlay menu, 24):
   - `designations` (default on): `bg` tinted by designation kind (dig blue, channel cyan, stairs magenta, ramp purple, smooth light gray, engrave white, remove red, chop green, gather yellow-green), priority digit as glyph when the `priority digits` sub-toggle is on.
   - `zones` (default on): `bg` tinted by zone type at low alpha, blended at `ZONE_TINT_ALPHA` over the cell's own `bg` and never darker than `ZONE_TINT_MIN_LUMA` in relative luminance (a tint on a black cell is lifted to that floor; glyph colours do not change); the tiles of the zone selected in the Zones panel blend at twice the alpha, with the same floor (where the floor makes that equal to an unselected zone's tint, its channels are scaled up by `1 + ZONE_TINT_ALPHA`, so the selection always shows); stockpiles gray-blue, farm plots brown, pastures green, bedrooms violet, dining halls gold, hearth hall orange, hospital white-red, barracks steel, tomb dark gray, dump dark yellow, fishing blue, gather olive.
   - `fluid levels`: level digits over fluid tiles.
   - `temperature`: `bg` ramp from `blue` at `TEMPERATURE_RAMP_COLD_C` and below to `red` at `TEMPERATURE_RAMP_HOT_C` and above, blended in between (computed for visible tiles only).
   - `jobs`: tints claimed jobs' target tiles `alert` and their workers' remaining routes `text_value`.
   - `squad stations`: station tiles take the `zone_barracks` tint and patrol tiles the `zone_range` tint, blended into the `bg` at `ZONE_TINT_ALPHA`.
   - `stockpile usage`: a stockpile's fullness is its used slots over its tiles, `(tiles − freeSlots) / tiles`; each of its tiles blends `green` (below one half), `yellow` (below full) or `red` (full) into its `bg` at `ZONE_TINT_ALPHA`.
   - `light`: a tile in comfort light (14's `comfortLightAt`: the hearth's square, lamps, burning candle stands, lanterns) takes the `glow_halo` background (discovered tiles only).
   - Debug `paths` tints every mover's remaining route `text_value`; `connectivity` tints walker labels through a cycle of base palette colours, leaving label 0 untinted; `chunks` tints chunk-edge cells `panel_border`. All four jobs/debug overlays change only `bg` through `blend` at `ZONE_TINT_ALPHA`. Claimed jobs and movers are indexed once per frame, never per cell.
   Overlays alter `bg` or replace the glyph but never hide a creature; when an overlay glyph would cover a creature, the creature wins.
   - A heard tunnel (18 § Siege breakers, diggers; not a toggle): every tile of its route after its start, to the fortress tile it breaks into, draws `·` in `hostile` over the cell's `bg`, at half strength (blended into the `bg`) where it is still to be dug; on undiscovered tiles too, and never over a creature. It is drawn after lighting, while its party is on the map.
9. **Lighting**: outdoor tiles at night are dimmed one step (two under storm); fog dims the surface one step; underground tiles are not dimmed (the player sees what the dwarves know). A cell whose look-down found only sky keeps the colour step 2 gave it (`sky_night` at night) and is not dimmed again.
10. **Cursor and selection**: the map cursor has its own colours whatever the tile, as the world map's cursor has: the tile's glyph in `black` on `world_cursor`, blinking as § Animation says. A selection rectangle inverts its border cells and a box being drawn all its cells (a cell whose two colours are nearly alike, as unexplored rock is, takes the text colour as its background instead, so the box shows everywhere) and a zone rectangle marks its tiles, all but the cell the cursor is drawn on, which keeps the cursor; a building ghost draws a black `▒` on `ghost_ok` or `x` on `ghost_bad` as `bg` by validity, and a black `♣` on `ghost_ok` on a tree its placement fells first (14 § Placement). A packed charge's fuse zone (03's `terrain.fuseZoneAt`; a tile in two zones belongs to the charge packed first) is drawn as the blast tool's ring, `∙` in `ghost_bad` on `black`, on every tile of it on the level in view: every charge's while the Designate panel is open, and one charge's while Look lists its face; the face keeps its charge, and a creature the map shows and the cursor keep their cells. Clipped UI text has a full-text tooltip in the status row and in a box by the hovered cell, wrapped over as many rows as it needs (24 § Input model, Mouse).

Bat roosts (08 § Bat roosts) are never drawn: a roost is not a tile kind and its bats are not creatures; only the guano it drops shows.

The world-map compositor draws a biome cell, replaces it with blue `~` for a river region, then with the civilization home glyph and color if present. A rejected filter region dims one step via `dim(c, 1)`; matching regions retain full color. The cursor, drawn after filtering, has its own colours whatever the biome: the region's glyph in `black` on `world_cursor`, blinking as § Animation says.

### Animation

Only presentation state animates; the simulation is discrete:

- The presentation clock is `ViewState.animFrame`, the app's wall clock in periods of `FLUID_ANIM_MS` (`core` never reads it). The fast phase is its parity; the 1000 ms clock (fire, blink, the hearth pulse) is `animFrame >> 1`.
- Active fluid tiles (04's `isActive`) alternate `≈`/`~` on the fast phase; settled tiles do not animate (a still lake looks still; a river shimmers).
- Crop foreground uses `grass_green` dimmed by 3/2/1/0 for stages 0/1/2/3; a ready crop flashes `green` for one 500 ms phase in each four-phase cycle. Read readiness through `plants.cropReady`, which requires the fourth stage to finish.
- Fire alternates `^`/`‼` and yellow/red.
- The hearth `bg` pulses.
- Rain (and storm) draws `'` on a few random outdoor cells per frame; snow draws `*`. The cells are the outdoor `open` cells with no creature, one in `PARTICLE_ONE_IN` chosen by a hash of the cell and the frame, so that a golden stays reproducible.
- A designated tile whose job is not done blinks on the fast phase (about 2 Hz), as 03's `terrain.designationWork(i)` says: **queued** (no worker has its job yet, or it has no job yet) alternates between the designation tint and the bare tile; **assigned** (a worker holds its job) keeps the tint and alternates between it and the tint brightened by `DESIGNATION_PULSE_FACTOR`; **blocked** keeps the steady tint. An undiscovered designation's outline does not blink. Phase 0 of the fast clock draws the steady tint, so a still frame (`animFrame` 0) shows every designation steady. With `ViewState.reducedMotion` (the Reduced motion setting, and always in a test build: e2e and screenshots) no designation blinks.
- The world map's cursor and the fortress map's cursor blink with the designation blink: phase 0 of the fast clock draws the cursor, phase 1 the region's or the tile's own cell; with reduced motion they are steady.
- Unconscious creatures blink; danger-flagged creatures (a dwarf being attacked) get a red `bg` flash for one second on the first attack of an attacker and defender pair; later attacks of the same pair do not flash again.

### Viewport and camera

- The camera is clamped so the viewport never shows outside the map, also on the frame where the sidebar shuts and the map view widens; when the sidebar opens again and the camera has not moved since, the view goes back to where it was before the sidebar shut. The map is not wrapped.
- `centerOn(tile)` sets the camera so the tile is centered and switches `z`.
- Changing `z` keeps `camX, camY`.
- Zoom changes keep the tile under the mouse cursor fixed.

### Text cells

Panels and bars are drawn as text into the same cell buffer by the UI's widgets: `fg` text colors (white, gray, yellow for shortcuts, cyan for values, red/green for bad/good), `bg` black or a dark panel color, inverted for selection. Panel borders use box-drawing glyphs. The renderer does not know the difference between a map cell and a text cell.

### Graphical mode

The graphical mode draws the map as code-drawn pixel art in the cut view of a steep diagonal projection, and the interface's cells with graphics (24 § Graphical interface). It reads the same readers as the glyph mode, decides what each tile shows by the same rules (§ Scene below), and changes nothing but presentation state. Where this section is silent, the glyph rule holds: a thing the glyph map shows, the graphical map shows, and a thing it hides (a stealthed hostile, a bat roost, an undiscovered tile's contents), the graphical map hides.

#### The mode

- The Display setting (24 § Settings) is `glyphs` (the default) or `graphics`; the Global key `F6` switches it on every screen (`ui-keymap-and-screens.md` § Global). A switch takes effect on the next frame. The level, the centre of the view, the open panel, the tool and the selection stay; no world state changes.
- The cell grid of § Canvas and cells is laid out in both modes, at the zoom in effect, with the same map rectangle, sidebar, log strip and status bar. In graphics mode the compositor does not compose the map rectangle: it leaves its cells as holes, the map is painted there in pixels, and every cell the interface writes over the map (a tooltip box, the tutorial's box, a dialog) is drawn over the picture.
- A test build starts in glyph mode; the address parameter `?display=graphics` starts it in graphics mode.

#### Projection

- The camera looks down a diagonal of the map, pitched steeply. Turned by the camera (0, 90, 180 or 270°), a world tile `(x, y)` has view coordinates `(u, v)`, and a point at height `h` levels draws at `sx = ox + (u − v) × ISO_TILE_W / 2`, `sy = oy + (u + v) × ISO_TILE_H / 2 − h × ISO_LEVEL_PX`. A tile's top is a diamond `ISO_TILE_W` × `ISO_TILE_H` pixels; a level is `ISO_LEVEL_PX` tall.
- Blocks, floors, ramps, stairs, fortifications and fluids take the level's height. Furniture, workshops' props, items, plants and creatures stand `ISO_OBJECT_PX` tall at a level, their true height at this pitch, so they read upright where a level is drawn short.
- A block shows three faces: its top at full light, its +v face (lower left) at 0.8 and its +u face (lower right) at 0.6. Every picture is drawn at whole pixels and scaled by a whole number (`ISO_ZOOM_LEVELS`), with no smoothing.

#### Camera

- The camera is a centre tile, the view's level `z`, a turn and a zoom. Its level is the same `z` the glyph view shows, and its centre is the glyph view's centre: the saved camera is the glyph one (`camX`, `camY`, `z`), and the graphics camera writes it back as it moves, so either mode opens a save on the same ground. The turn starts at 0 on each load; the graphics zoom is a preference (24 § Settings).
- The zoom `Auto` takes the largest level of `ISO_ZOOM_LEVELS` at which the map view, with the sidebar shut, is at least `ISO_AUTO_MIN_TILES` tiles wide (`ISO_TILE_W × zoom` pixels each), and 1 when none is. `Ctrl` + wheel, `Ctrl+↑` and `Ctrl+↓` step it and keep the point under the pointer fixed (the view's centre when the pointer is off the map), and the level reached becomes the Graphics zoom preference.
- Changing the level keeps the ground under the view's centre on the screen's centre: the picture moves by a level's height. A quarter turn keeps the centre tile. The centre is clamped to the map; the map is not wrapped.
- Whatever moves the saved camera (a load, `centerOn`, the glyph view before a switch) moves the graphics centre to the glyph view's centre; a switch to glyphs writes the graphics centre and level back first, so the switch keeps them both ways. Look's follow keeps the thing inside the middle half of the map view's pixels, as the glyph follow keeps it inside the middle half of its cells. When the sidebar opens or shuts, the picture keeps its place against the map view's top left, as the glyph map does.
- `centerOn(tile)` sets the centre and the level, as in glyph mode.

#### The cut

- Everything above the view's level is gone: no fade, no ghost, no outline. The view's level is drawn whole, every tile of it in the map box.
- A tile below the view's level, to `ISO_LEVELS_BELOW` levels down, is drawn where it can be seen: its top when every tile above it up to the view's level is see-through, and a side face when the neighbour on that side, on its level, is not solid and every tile above that neighbour up to the view's level is see-through. See-through tiles are `open` tiles (with or without fluid) and glass floors. Below that depth the column shows `sky` outdoors and `abyss` underground, as the glyph look-down does. There is no fog: a level below is drawn at its own colours.
- A solid tile of the view's level whose tile above is not `open` (rock, a floor, a building's ground) shows its top as the **cut**: one dark plane, faintly tinted by its material and hatched, so all the rock of the level reads as one surface and what is dug into it stands out lit. A solid tile with open air above shows its natural top (grass, snow, rock).
- The cut's hatching is its material class's pattern, as a section drawing hatches: stone diagonal, soil stippled and sand finer, clay dashed, ore hatched and dotted, gem in small diamonds, obsidian in heavy diagonals, ice in small stars, glass in short double strokes, ward stone in bands, wood in grain, metal cross-hatched. Each pattern repeats every 16 × 12 px or a divisor of it, so neighbouring tiles join with no seam.
- The cut leans `CUT_TINT` of the way from its dark plane toward its material's colour. An ore or gem vein (material class `ore` or `gem`, deepsilver ore among them) leans `CUT_TINT_VEIN` toward it instead, and its hatching is drawn in the material's colour lightened `CUT_VEIN_LIGHT` toward white, so a vein reads at a glance as coloured marks on the dark plane, as the glyph map shows it in its colour.
- An undiscovered tile is a solid block in `undiscovered` with no texture and no cut hatching, on every level drawn; the overlays the player placed there are drawn on its top, as in glyph mode.
- Lighting is the glyph rule's: outdoor tiles at night are darkened one step (two under a storm), fog darkens the surface one step, the underground is never darkened. A step multiplies a picture's colours by `DIM_FACTOR`.

#### Draw order

- Levels are drawn bottom to top. Within a level, tiles are drawn in ascending `u + v`, ties by `u`. Within a tile: the terrain (block or floor, ramp, stairs), the fluid, the ground overlays (designations, zones and the other tints of § Overlays), a blood stain, the items, the building, the plant, the creatures, the projectile and effects. A tree reaches into the level above and is drawn with the tile it stands on.
- Static pictures (terrain, items, buildings, trees, saplings and shrubs, ground overlays) are drawn first for the level, and the moving ones (crops, stumps, blood stains, creatures, projectiles, effects, flowing fluids, mist, smoke, fires and weather, and the items of § Items drawn with them) after them in the same order. Of the static pictures, the flat ones (floors, the ground under a plant or a boulder, the sky, the overlays on the ground) are drawn first, every tile's, and the standing ones (blocks, ramps, stairs, boulders, webs, still fluid surfaces, items, buildings and plants) after them, so a floor in front never cuts a picture that reaches past its tile.
- A moving picture is then covered again by every opaque standing static picture drawn after it on its level that overlaps it on the screen: on the tiles in front of it (the three tiles `(u + 1, v)`, `(u, v + 1)` and `(u + 1, v + 1)`, and a tall one up to four rows in front), beside it on its row to the right, and on its own tile in a later layer. Each such picture is drawn again in its own place among the moving pictures (its tile, then its layer, before that tile's moving pictures of the same layer) and only within the box the moving pictures of that tile cover, so it covers the moving pictures behind it and none in front of it, and changes nothing outside that box: a dwarf behind a wall, a barrel or a shrub stands behind it, and a dwarf in front of the wall, or standing on a workshop's tile, is not covered by it. A see-through static picture (a fluid's surface, a planned building) is not drawn again.
- The cursor's outline, the hover outline and the marks of § Cursor and marks are drawn last, over everything.

#### Scene

What a tile shows (whether it is discovered, its terrain and finish, its fluid and fire, the building and the footprint piece on it and its state, the top item by step 5's rule, the creatures in step 6's rank order, the projectile, and every overlay's value) is decided once, for both modes, by the scene of `render/scene/`; the compositor turns a scene tile into a cell and the graphical renderer into pictures. A rule of what is shown is never written twice.

#### Terrain pictures

- A wall is a block in its material's colour: rough walls with a broken stone texture (three variants by tile hash), smoothed walls plain, engraved walls carved, constructed walls coursed blocks. Soil, sand and clay walls are drawn in their own grains (earthy with strata and pebbles, fine and rippled, smooth and cracked); a wall of an ore is dark rock with bright veins and flecks in the ore's colour, of a gem dark rock with faceted crystals; obsidian has conchoidal ridges; ward stone is banded; ice is translucent. Built walls of wood are logs, of metal riveted plates and of glass glass blocks. The faces of an ice or a glass wall are partly see-through: drawn again over a creature behind it (§ Draw order), it lets the creature show through.
- Floors are diamonds in their material's colour: rough, pebbled and stony by the hash of § Compositor step 2 (natural outdoor surfaces vary as there, with the biome's tints and flowers), smoothed, engraved, paved, grass (cave moss in its blue-green), mud, snow and ash over what they cover. A bare rough floor of soil, sand, clay, ore, gem, obsidian, ward stone or ice is drawn in that material's grain (an outdoor one keeps the surface variety's colour); a floor that grass, moss, mud, snow or ash covers shows the surface alone. Built floors of wood are planks, of metal tread plate, of glass panes. A constructed glass floor is drawn at half opacity over what lies below it.
- A ramp is a slope rising toward the solid neighbour it leans on: grassed with bare risers when grass or moss covers it, worked slabs when built (planks of wood), else bare (earthy of soil); stairs up, down and up/down are cut steps with their openings (wooden steps of wood, earthen ones of soil); a fortification is a wall with slits; a boulder is a stone, an ore or gem boulder veined or crystalline, a bone one a skull on crossed long bones.
- A tile with a web has one strung across it, in its own pale silk, drawn over its terrain.
- A sapling, shrub, tree and crop are plants (§ Plants), standing on the ground of their tile: its grass, else the floor of the rock or soil below it. A boulder stands on the same ground.

#### Fluids, fire and weather

- Water fills a tile to its level: its surface stands `level / FLUID_MAX_LEVEL` of the level's height over the floor, rounded to a whole pixel, in the colour of its band of the water ramp (1–2, 3–4, 5–6, 7), translucent so the floor shows through at levels 1 and 2 and hardly at 7, with its +u and +v sides drawn where the tile in front on its level is not a block and holds less of it. The surface's texture runs on from tile to tile, so a lake reads as one surface. An active tile's surface flows, pale streaks moving along it in four frames; a settled one is still, glinting. Magma is the same with the magma ramp, opaque, a glowing melt with dark crust drifting on it, the melt and crust drawn in greys that the band's ramp colour tints and the bright seams and bubbles in the glow layer in their own colours, and is not darkened at night. Ice is a block or floor of `ice`, drawn as terrain.
- Mist and smoke are pale and dark drifting veils over their tiles. A burning tile has flames, three frames, over whatever burns, a burning tree in its crown too; flames are not darkened at night. A burning block (a wooden wall or fortification alight) has its flames standing on its top where its top is drawn, still, in a frame its place picks, and they cover what stands behind it as the block does. Each tile's veil starts at a frame of its own, so a field of veils does not move in step.
- Rain and snow fall on the outdoor ground in view (an outdoor tile that is not empty air, a liquid's surface included), each tile carrying a falling drop and its splash, or a drifting flake, for one cycle in `PARTICLE_ONE_IN`, chosen by the hash of § Animation. Fog, a heatwave and a cold snap lay a veil over every outdoor ground tile. A storm strikes now and then: a stroke of lightning onto a ground tile and the outdoors flashing white for one frame. A strike of 06 (`LightningStrike`) draws the same stroke on its own tile, through its four frames from the first frame after the event, and the same flash on its stroke frame, so the stroke falls where 05's fire may start; the strike is the renderer's memory and is not saved. With Reduced motion no drop, flake, stroke or flash is drawn and every veil is still.

#### Buildings

- A building is drawn in its material's colour from its sprite, with two facings mirrored to four by its orientation and the camera's turn. A workshop is drawn as the pieces of its footprint, one per tile, each piece by its offset after the orientation, with its trade's props (anvil and coals, saw and planks, still, loom), and a working loop of three frames while a job runs at it.
- A multi-tile building's sprite holds its pieces as animations: `<u>,<v>` is the piece at view offset (u, v) in its footprint, and `<u>,<v>/work` that piece's working loop, present only on the pieces that move or burn (the still piece is drawn otherwise). Its drawn facing 0 is the footprint as the unturned camera sees it (offset (dx, dy) at view (dx, dy)) and its drawn facing 3 the footprint turned a half turn (at (w − 1 − dx, h − 1 − dy)); a mirrored facing (1, 2) shows at view (u, v) the drawn piece (v, u), flipped. Each piece is cut from the whole at its tile's sides, so the pieces drawn in tile order make one picture with no seam.
- A planned building is its picture at half opacity in `text_dim`; a planned construction (a wall, a floor, a paved floor, a ramp, stairs, a fortification), which is a tile once built, is its built tile's picture, a ramp rising toward the back. One under construction is the shared scaffold: wooden poles at the tile's corners, a little taller than a thing standing there, planks round them at half height and at the top, and a brace across each near side. A ruin's wreck is its picture darkened one step.
- States are pictures: a door shut, open (also while a creature stands in it) and locked (with a red bar); a bridge raised and lowered; a floodgate shut and open; a lever left and right; a trap armed and sprung (a ruin's unowned armed trap ringed in `red`); a cage empty and holding a creature (the creature drawn inside). A one-tile building whose picture shows a side (the hatch's lid open on one edge, the weapon trap's axle, the stone-fall trap's frame, the blast trap's fuse) has two drawings, so it turns with the camera; a symmetric one (the pressure plate, the cage trap, the spike trap) has one, shown as drawn at every turn. The hearth glows and its glow pulses on the 1000 ms clock.
- A charge packed and waiting is drawn as what was packed (a keg, a cask, a rune) on its face.

#### Items

- The top item of step 5 is drawn on the tile's floor: its row's sprite in its material's colour, or in the row's own colour where the row names one (soap, a burst rune, a meal). A stackable item of more than one unit is drawn as its pile (its row's pile picture, else its sprite's pile state, else the generic pile, in the item's colour); a container (a barrel, a bag, a bin, a bucket, a pot, a basket) is drawn full while it holds something and open and empty otherwise; several items on a tile add a small heap behind the top one (the generic heap in `gray`). A tile's items are a standing static picture of its chunk's layer, drawn again over a moving picture behind them as § Draw order says. On a building's tile the building is drawn over them, for readability: the furniture, workshops, statues and doors are what the player needs to see, and a stockpile's goods often lie on them. On a tile with a tree, a sapling or a shrub (and no building) the items are drawn after the plant, over it. They are drawn with the moving pictures instead, in their place before the tile's building, when a picture of them moves (a rotten thing's flies), when one reaches further to a side than a static picture may (§ Performance: a big creature's corpse), and when their tile holds a fluid (whose flowing surface is a moving picture). An item has no facing: it is drawn as it lies, the same whichever way the camera turns.
- A corpse is its species' fallen picture over a blood stain (a dwarf's in its looks and the gear it wore), a skeleton its body plan's bones, a body part a small red lump; a rotten item is tinted `rot_green` with flies, which move on the animation clock. Items inside a building's container show as the container.

#### Plants

- A tree is drawn by species in its season (spring, summer, autumn, winter) in one of two shapes by tile hash; a fungus tree has its cap. A sapling is a sprig, a shrub a bush. A tree or shrub on a tile that step 2 draws in the darker shade is drawn darker by the same factor; the lighter shade leaves the picture as drawn, since a picture drawn in its own colours is shaded by multiplying. A shrub shows fruit while it is mature (not regrowing after a gather or a graze). A plant has no facing: it is drawn the same at every turn. An outdoor shrub has a winter look (bare twigs, or its leaves under snow); a fungus tree and a cavern patch have no seasons.
- A crop is drawn at its growth stage, four stages, with the moving pictures, since it grows with no event; a ready crop sparkles, three glints in `green` over it, for the one 500 ms phase in four in which § Animation flashes it, and not at all with Reduced motion. A crop seen to lose a stage (07's heatwave wilting) is drawn withered, brown and with no sparkle, until it is seen to grow a stage again: the renderer remembers the stage at which it last drew each crop, so a crop that wilted out of view is drawn at its stage.
- A tree felled (03's `TreeFelled`) leaves its stump on the floor it became, drawn with the moving pictures for a game day from the first frame after the felling, while that floor stays a floor with no building or crop on it. The stumps are the renderer's memory and are not saved.
- A plant whose row has no art of its own is drawn by its kind's picture (§ The sprite atlas, Fallback) in its row's colour, and the darker plant shade multiplies it as it does a row's own art.

#### Creatures

- A creature is drawn by species: its sprite, facing the way it last stepped (four facings on the diagonal, two drawn and two mirrored; a step along a view diagonal faces its `u` side, one never seen stepping faces a way chosen by its id, and a creature striking faces what it strikes), in one of its animations: idle, walk while it moves, attack on its blows, hurt on a hit, asleep, and lying when unconscious or dead. Lying and asleep win over the rest; a blow plays the attack once and a new wound the hurt once; a creature walks while its steps come within one walk cycle of each other, and idles out of step with its neighbours. Dwarves are drawn as a body with hair and beard from their appearance (hashed from the name, the same as the portrait, 24 § Graphical interface) and the clothing, armour and weapons they wear and hold drawn over it, each piece in its item's material colour (a piece of clothing of a `cloth` material dyed by the looks' clothing colour: the cloth's colour times it) and posed with the body in every frame: the clothes, the worn pieces (clothing under armour, from the legs up, the cloak outermost), the beard and hair, the headgear, then the shield and the weapon. A fallen dwarf's gear lies with it, its weapon on the ground beside it. A child is the small body, with no gear drawn. A young animal (one still juvenile) is drawn by its species' young picture, `creature-young:<id>`, idle and walking, in its species' colour, where one is drawn, and as its species in its other animations and where none is drawn.
- A creature drawn in its species' colour whose colour is dark (relative luminance under `CREATURE_RIM_LUMINANCE`) has a rim: its pixels just inside the outline are tinted by its colour moved `CREATURE_RIM_LIFT` of the way toward `text`, dimmed by the tile's light as the rest, so a yak or a bear reads against cut rock and at night.
- State shows as it does in glyph mode, by colour, and not by colour alone: a ring under the feet in the state colour of step 6 (need, wounded, asleep, on duty, child, hostile in `hostile`, a trader in its civilization's colour), with the wounded also limping and the asleep with a `z`; a creature under a ward shimmers in `ward_cyan`; a glowing wearer lights its 3×3 as step 6 says; the attack flash tints the creature red for its second. A raider (24 § Graphical interface › The alert moment) wears, round its hostile ring, a ring in `danger` and a fainter one round that, whose opacity steps 0.6, 0.45, 0.3, 0.45 on the frame clock, held at 0.6 with Reduced motion.
- A creature that has just stepped is drawn sliding from its last tile to its tile over `ISO_STEP_TWEEN_MS`; it is on its tile for picking, hovering and every panel. With Reduced motion it is drawn on its tile, and every animation keeps its first frame.
- Up to three creatures on one tile are drawn side by side within the diamond, in rank order, the first in front; with more, the rest cycle into the third place on the 1000 ms clock. A stealthed hostile is not drawn.

#### Projectiles and effects

- A projectile is its ammunition's sprite (an arrow, a bolt, a stone in its stone's colour) turned along the screen direction of its flight, so it turns with the camera, and drawn half a standing thing's height (`ISO_OBJECT_PX` / 2) above its path; between the places the simulation gives it, it slides over one tick at normal speed. A natural missile with no item flies as an Emberbolt when it is fire, else as a stone.
- A spell is drawn by its effect's sprite: its cast at the caster on the caster's blow; for a bolt, its flight while it flies, with a trail of sparks behind it, and its impact where it ends; Firebloom's orb flies from the caster to its target's tile over `FIREBLOOM_DELAY_TICKS` and bursts there when the bloom strikes; every other spell's impact follows its cast: Daze and Dread on the target and Mend on the patient (its `SpellCast`'s tile), Ward on every creature it wards (each `Warded`), Call on the summon.
- A melee blow at a target beside the striker draws its weapon class's swing arc toward the target (a staff or a wand a staff's, a ranged weapon a blow's), and a creature with no weapon its natural attack's bite, claw, horn or blow.
- A new wound flashes on the creature; a bleeding one sprays blood and leaves a stain on its tile's floor, unless the tile is open. The stain stays until the tile changes (its kind or material, or a fluid over it) or `ISO_STAIN_DAYS` pass. It is drawn on the ground, under a creature that stands on it, and is hidden while an item lies on it.
- Every blast (03's `Blasted`, whatever set it off: a charge, a misfire, powder set off by fire, a jolted cask of oil, a blast trap, a burst rune) flashes at its tile and throws fire, smoke and stone, a burst rune's in cyan.
- Light (casts, flights, impacts, the hit flash, a blast) is not dimmed by night or fog. With Reduced motion each effect shows its first frame for as long as it would play, on the simulation's clock, and nothing slides.
- The map learns what the readers show from the readers: a projectile entity, a new blow (16's last engagement), a new wound, a cast (a blow by a channel's holder). What leaves nothing in them to find it learns from the events (§ Events consumed): a blast, and where a Daze, Dread, Mend or Ward lands.

#### Overlays

- The overlays of a tile of the view's level are drawn on the topmost drawn surface of its column: the tile's own top (a block's top a level up, the cut or a floor), the liquid in it at the liquid's height, or, through open tiles, the first surface below (the lowest level drawn when the column is open all the way); never over a creature, an item or a building's picture. The overlays of the levels below the view's are not drawn, as in glyph mode.
- Every tint of step 8 is a diamond filled at `ZONE_TINT_ALPHA` (the selected zone at `ZONE_SELECTED_ALPHA_FACTOR` times it) in its palette colour lifted so that its brightest channel is at least 192, its hue kept: the zone and designation colours are dark backgrounds for glyphs, and unlifted they would only darken the lit ground. A designation fills its diamond at 0.45 in its kind's tint and outlines it inside its edge in the same tint, and keeps step 8's blink (§ Animation: queued, assigned, blocked); a designation on an undiscovered tile is a dashed outline in its tint on the unexplored block's top, steady. A zone also draws a border along its edge (each side whose neighbour on the view's level is not in the zone), in its tint, dashed two pixels on and two off, and solid for the selected zone.
- The small marks go over the tints: the priority digit (with `priority digits`) and the fluid level are white numerals three pixels wide and five tall, outlined dark, on the diamond's middle (the fluid level beside the digit when a tile shows both); the stockpile usage tints the diamond in its band's colour and draws a band 14 px wide and 2 px tall below the diamond's middle, its fullness in that colour over a dark ground.
- The jobs, paths and debug overlays tint diamonds as their glyph versions tint cells; a heard tunnel is a dotted line of `hostile` along its route, a small dot on each tile, at half strength where it is still to be dug; a fuse zone is a ring of `ghost_bad` dots.

#### Cursor and marks

- A mark of a tile is drawn on the tile's drawn surface, the one picking answers: a block's top, else its floor plane. The marks go over everything, in the order the screen paints them, then the hover outline, then the cursor.
- The map cursor is a diamond on the view's level filled in `world_cursor` at half opacity and outlined in it, blinking as § Animation says; over a see-through tile a thin line drops from it to the surface seen below. The tile under the pointer is outlined in `text` when the cursor is not on it (in the blink's hidden phase as well).
- The marks the interface hands the map are drawn on the view's level in the colours their cells use. A box being drawn fills every tile in `text` at 35% opacity (the glyph map inverts its cells), a selection only its border tiles, and both outline the box's edge in `text`. A zone rectangle's valid tiles fill in `text_good` and its blocked ones in `text_bad` with a black cross; a room's openings are `text_bad` and the depot's gaps `alert`, each with a black cross; the blast preview's cube and a burst rune's line fill in `ghost_bad`; each of these at half opacity. A fuse zone, and the blast preview's ring, is a `ghost_bad` dot on each tile.
- A building ghost is drawn where its tiles lie: on each footprint tile the building's picture (a workshop's piece of that tile, by its footprint's quarter turn as § Buildings draws it) at 60% opacity tinted `ghost_ok` or `ghost_bad` by the tile's validity, over the tile's diamond filled in the same colour at 30%, with a `red` cross on a tree it fells.

#### Picking

- The tile under a pixel is the tile of the view's level whose drawn surface the pixel shows: a solid block's top is tested before the floor in front of it; through open tiles, the surface seen below answers with the open tile on the view's level above it. So a click on a wall's top picks the wall, and every tool, the cursor and the hover line act on the view's level, as in glyph mode.
- A click that lands on a creature's picture is a click on that creature's tile, the topmost picture first, even where the picture stands over the tile behind it.

#### Keyboard and mouse

- Every key does what it does in glyph mode. The arrows pan the view one tile along the screen arrow (a diamond's width across, its height up or down); with the map cursor shown they move it one tile along the diamond's edges, each arrow turned 45° clockwise (`↑` toward the top right, `→` the bottom right, `↓` the bottom left, `←` the top left), so every tile can be reached, and the view scrolls by whole arrow steps to keep it `CURSOR_SCROLL_MARGIN` cursor steps from the edge (a cursor step moves its diamond half a width across and half a height down).
- `Ctrl+←` and `Ctrl+→` turn the camera a quarter left and right (the Map keymap's turn rows; in glyph mode they do nothing): `Ctrl+→` turns the picture a quarter clockwise on the screen, `Ctrl+←` a quarter anticlockwise. A turn keeps the centre and does not end Look's follow. `<` and `>` change the level; `Home` centres on the hearth.
- The wheel steps the level as in glyph mode, and `Ctrl` + wheel zooms. A left drag with no tool and no panel picking pans the view: once the pointer has moved `MAP_DRAG_PX` (24 § Tuning constants) from the press, the ground under it follows it; a press released before that is a click, and the click ladder acts on its release. `Shift` + left drag makes the no-tool selection of 24 § Input model, and its press is the click as in glyph mode. A middle drag or `Space` + left drag pans in both modes, the ground following the pointer pixel by pixel in graphics mode.

#### The sprite atlas

- Every picture is drawn by code once, when graphics mode first starts (glyph mode loads no art), into the atlas's pages, keyed by content id: `tile:<kind>/<finish>`, `building:<id>`, `item:<id>`, `creature:<id>` (and `creature-young:<id>` for a species' young), `plant:<id>`, `fx:<id>`, `icon:<id>`, and the world map's `world:<id>` (24 § Graphical interface › Screens outside the fortress). A portrait is not an atlas picture: the interface draws each one from a creature's looks when it is first shown and keeps it (24 § Graphical interface › Portraits).
- **Materials are tints.** A wall, a floor, an item or a piece of furniture is drawn once in neutral greys and coloured by its material's palette colour at draw time. What a picture carries of its own colour is kept out of the tint in two layers of its frame, drawn over it: an **accent** (cloth, paint, straw, wax, logs) in its own colours, lit by the tile's lighting step, and a **glow** (fire, embers, magma, glowing runes and panes) in its own colours, never darkened by the night. A pixel drawn in front of a glow or an accent within the picture covers it. A ghost or a wash in one colour (a planned building, a mark's ghost) tints the layers with the rest. A tile picture that looks different by what it is made of is refined by its material: `<key>/<material id>`, else `<key>/<material class>`, else `<key>` itself, the first that has art (`tile:wall/rough/ore`, `tile:floor/rough/sand`, `tile:cut/section/metal`, `tile:stair/up/wood`); a refined picture is still tinted by its material. No other picture has art by material.
- **Fallback.** A key resolves to the most specific picture that exists: a creature to its own, else its body plan's, else its glyph; an item to its own, else its category's (the longest category path first), else the generic heap, else its glyph; a building to its own, else its function tag's, else its glyph; a plant to its own, else its kind's, else its glyph. The glyph fallback is the row's glyph in its colour, upright on a small dark plinth. So a new content row is drawn at once, and gains art when art is drawn for it; no content table carries a sprite column.
- **Animation and facings.** A sprite has one or two drawn facings (the others mirrored) and named animations of a few frames each; a frame lasts `ISO_FRAME_MS` on the presentation clock. The sun stays on the screen's left at every facing: a drawing whose faces are lit by side (top 1, the lower left 0.8, the lower right 0.6) is not simply flipped for its mirror. With two drawn facings the mirror is drawn again with the two sides' light swapped, then flipped; with one, the thing is symmetric and is shown as drawn in every facing. Any other drawing's mirror is its frame flipped. With Reduced motion every animation shows its first frame, fluids are still, weather particles are not drawn and nothing blinks.

#### Performance

- The static pictures of each level (the items too, but for those of § Items drawn with the moving pictures) are drawn into cached layers by chunk, level, turn, lighting step and the view's level (the cut decides what a level shows): two per chunk, its flat pictures and its standing ones, every chunk's flat layer drawn before every chunk's standing layer. A layer is redrawn only when its chunk is render-dirty or the lighting steps. A tile's change dirties its chunk on every level, since it can change what the cut shows below it (§ Events consumed, and `TilesDiscovered` and the buildings placed, completed and removed, a new season, and a shrub gathered, grazed or regrown; a tile on a chunk's edge dirties the chunk across it too; and a face whose packed charge came or went, which the renderer asks 03 once a frame, since a charge taken up again has no event); a change to the items lying on a tile dirties its chunk on that level alone (the chunks whose items changed, which the renderer asks 13 once a frame through `items.renderChangesSince`, since an item is lifted and dropped with no event). The ground overlays lie in the cached layers, and a layer's key also carries what its overlays show that no event marks: the toggles; the selected zone, on the chunks it covers; the work state of the designations the layer drew and, while one of them blinks, the blink's phase, so the two pictures of a blink are both kept; the squad stations, job targets, heard tunnels and stockpile bands of its chunk; while those overlays are on, the surface temperature and the walkers' connectivity revision. The overlays on a liquid, and the routes of `jobs` and `paths`, which move every step, are drawn every frame with the moving pictures. Each frame draws the cached layers, then the moving pictures of the tiles in view. The moving pictures are asked for only where they can be: a layer names once a frame the tiles it may draw on (the creatures' tiles and the glow round a worn light, the effects playing and the stains, the items left to the moving pass, the ground while the weather shows or a strike plays), or marks them as its static pass builds the chunk (a building whose picture moves), and is called on those of the tiles in view alone; the fluids, the overlays and the crops are asked on every tile.
- A level's standing layers are drawn chunk by chunk, in painter's order of each chunk's nearest corner, so two tiles of different chunks can be drawn against painter's order: side by side on one row (neither in front of the other), or on different rows at least three half-tiles apart. A static picture therefore reaches at most `ISO_TILE_W × 3 / 4` px to either side of its anchor (every terrain, building and plant picture does); an item picture that reaches further is drawn with the moving pictures. In one frame at most `ISO_LAYER_REDRAWS_PER_FRAME` layers are built that have an older layer of their place (the same chunk, level, turn and view level, under another lighting step, other overlays or an older version) to stand in, nearest the view's centre first, and past the first no more than `ISO_LAYER_BUILD_OPS_PER_FRAME` ops by their older layers' count; the others draw that older layer until their turn, a picture one step old. A layer with none (after a turn or a level change) is built at once, so the picture is always whole. A layer built again whose flat pictures came out as they were keeps its flat layer and version. Likewise at most `ISO_LAYER_REDRAWS_PER_FRAME` layers are drawn into the canvas backend's cache in one frame; the others are drawn op by op that frame. A kept layer whose new version has the same bounds is drawn again only within the box of the ops between those the two versions start and end with alike.
- At a zoom above 1 the canvas backend draws the frame at zoom 1 into a canvas of the view and blits it once, scaled with no smoothing: every op lies at whole world px, so each device pixel is the one it would be drawn op by op. The background and the static layers up to the first level with moving pictures form its base, kept from frame to frame; a layer of the base that changes is drawn again within its box only.
- The budget is in [`performance-budget.md`](../01-architecture/performance-budget.md) § Rendering budget.

#### Save, replay and determinism

The graphical mode is presentation only: it draws on no random stream (its variety comes from tile hashes and from appearances hashed from names), submits no command the glyph mode does not, and writes nothing to a fortress save. A world played in either mode, or switched between them, has the same hash, and a replay plays the same in both.

## State

Presentation-only: atlases, cell buffers (two, for change detection), camera, animation phase, overlay toggles, last-frame hashes; in graphics mode also the sprite atlas, the cached static layers, the graphics camera's turn and zoom, each creature's last step and facing and the last blow and wounds it was seen with (forgotten when it leaves the view or dies), the effects playing (each creature's last blow and wound counts, each projectile's last place on its path, the casts, swings, hits and blasts, Firebloom's orbs, the events heard since the last frame) and the blood stains by tile, the packed charges last seen, the stumps of trees felled within the day, each crop's last drawn stage and whether it has wilted since, 06's lightning strikes still drawing, and the creatures' sprite boxes of the last frame for picking. None of it is saved except camera, `z`, the zoom in effect and overlay toggles (in the `ui` save section). The display mode and the graphics zoom are preferences in the settings store (24 § Settings); the turn is not kept.

## Interfaces

- `render.compose(readers, uiState) → CellBuffer`
- `render.draw(cellBuffer)`
- `render.registerOverlay(spec)` (from the registration API)
- `render.cellAt(mouseX, mouseY) → { col, row }`, `render.tileAt(col, row) → TileIndex | null`
- `render.centerOn(tile)`, `render.setZoom(z)`, `render.camera()`

### Events consumed (presentation subscriber)

`TilesChanged`, `FluidsChanged`, `EntitiesMoved`, `BuildingStateChanged`, `ZoneChanged` (mark chunk render-dirty; the compositor may cache unchanged chunks' base cells), `AttackResolved` (flash). In graphics mode the map layers also hear `Blasted`, `SpellCast` and `Warded` (the effects played), `LightningStrike` (the stroke on its tile) and `TreeFelled` (the stump). The announcement log pauses and centers through its presentation path, without an additional simulation event.

### Registrations

None; this is the registrar for overlays.

## Player-facing behavior

Everything visible, in the display mode the player chose. The overlay menu (24) lists overlays with their toggles; the legend panel (`?` › Legend) lists glyphs and colors by category, generated from the content tables.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `LOG_ROWS` | 3 | Announcement strip above the status bar (*unmeasured*) |
| `ATLAS_COLOR_CACHE` | 128 | Colored atlases kept (*unmeasured*) |
| `ATLAS_FONT_DESIGN_PX` | 8 | The bundled font's design grid, pixels square |
| `ATLAS_FONT_SAMPLE` | 4 | Times the design size at which the font's shapes are read |
| `DIM_FACTOR` | 0.55 | Per dimming step (*unmeasured*) |
| `FLUID_ANIM_MS` | 500 | *unmeasured* |
| `AUTO_ZOOM_MIN_COLS` | 100 | Columns the `Auto` zoom keeps at least (*unmeasured*) |
| `AUTO_ZOOM_MIN_ROWS` | 56 | Rows the `Auto` zoom keeps at least (*unmeasured*) |
| `ZONE_TINT_ALPHA` | 0.25 | Blend factor for zone backgrounds (*unmeasured*) |
| `DESIGNATION_PULSE_FACTOR` | 1.5 | An assigned designation's tint on its bright phase, every channel times this (*unmeasured*) |
| `ZONE_TINT_MIN_LUMA` | 0.18 | Least relative luminance of a zone's background (*unmeasured*) |
| `TEMPERATURE_RAMP_COLD_C` | −20 | At or below this the `temperature` overlay is `blue` (*unmeasured*) |
| `TEMPERATURE_RAMP_HOT_C` | 40 | At or above this the `temperature` overlay is `red` (*unmeasured*) |
| `PARTICLE_ONE_IN` | 16 | One eligible outdoor cell in this many carries a rain or snow particle each frame (*unmeasured*) |
| `SURFACE_PATCH_PERIOD` | 7 | Period in tiles of the patch field that groups surface tints (*unmeasured*) |
| `GRASS_TINT_ALPHA` | 0.55 | How far grass leans toward its patch's tint, at most (*unmeasured*) |
| `ROCK_TINT_ALPHA` | 0.5 | How far bare rock in a lichen or moss patch leans toward its tint (*unmeasured*) |
| `ROCK_TINT_FROM` | 0.45 | Share of the patch field above which bare rock carries lichen or moss (*unmeasured*) |
| `PLANT_SHADE_LIGHT` | 1.25 | A tree's or shrub's lighter shade, every channel times this (*unmeasured*) |
| `PLANT_SHADE_DARK` | 0.3 | A tree's or shrub's darker shade, blended this far toward black (*unmeasured*) |
| `ISO_TILE_W` | 32 | Width of a tile's top diamond in the graphical mode, px at zoom 1 |
| `ISO_TILE_H` | 24 | Height of a tile's top diamond, px at zoom 1 |
| `ISO_LEVEL_PX` | 10 | Height of a level: a block's side, px at zoom 1 |
| `ISO_OBJECT_PX` | 15 | Height a thing standing on a tile is drawn at (furniture, items, plants, creatures), px at zoom 1 |
| `ISO_ZOOM_LEVELS` | 1, 2, 3, 4 | The graphical map's whole-number scales |
| `ISO_AUTO_MIN_TILES` | 24 | Tiles across the map view that the graphical `Auto` zoom keeps at least (*unmeasured*) |
| `CUT_TINT` | 0.18 | How far the cut leans from its dark plane toward its material's colour (*unmeasured*) |
| `CUT_TINT_VEIN` | 0.6 | How far the cut of an ore or gem vein leans toward its material's colour (*unmeasured*) |
| `CUT_VEIN_LIGHT` | 0.35 | How far a vein's hatching on the cut is lightened from its material's colour toward white (*unmeasured*) |
| `ISO_LEVELS_BELOW` | 8 | Levels below the view's level the cut draws through open tiles (*unmeasured*) |
| `ISO_FRAME_MS` | 125 | Length of a sprite's animation frame (*unmeasured*) |
| `ISO_STEP_TWEEN_MS` | 150 | Time a creature's picture takes to slide from its last tile to its tile (*unmeasured*) |
| `ISO_WATER_ALPHA` | 0.55, 0.8, 0.85, 0.9 | Water's opacity on the graphical map by band (levels 1–2, 3–4, 5–6, 7) (*unmeasured*) |
| `ISO_VEIL_SLOW` | 4 | A veil's frame (mist, smoke, fog, heat, frost) lasts this many `ISO_FRAME_MS` (*unmeasured*) |
| `ISO_VEIL_ALPHA` | 0.7 | A veil's opacity (*unmeasured*) |
| `ISO_RAIN_CYCLE` | 8 | A raindrop's life in sprite frames (*unmeasured*) |
| `ISO_RAIN_FALLING` | 5 | The frames of it spent falling; it splashes for the rest (*unmeasured*) |
| `ISO_RAIN_FALL_PX` | 36 | How far a raindrop falls, px at zoom 1 (*unmeasured*) |
| `ISO_SNOW_CYCLE` | 16 | A snowflake's life in sprite frames (*unmeasured*) |
| `ISO_SNOW_FALL_PX` | 40 | How far a snowflake drifts down, px at zoom 1 (*unmeasured*) |
| `ISO_STORM_SLOT` | 4 | A storm slot's length in sprite frames: the stroke's four (*unmeasured*) |
| `ISO_STORM_ONE_IN` | 12 | One storm slot in this many strikes now and then (*unmeasured*) |
| `ISO_STRIKE_ONE_IN` | 256 | One outdoor ground tile in this many takes a striking slot's stroke (*unmeasured*) |
| `ISO_FLASH_FRAME` | 1 | The stroke's frame on which the outdoors flashes white |
| `ISO_FLASH_ALPHA` | 0.45 | The flash's opacity (*unmeasured*) |
| `ISO_STAIN_DAYS` | 3 | Days a blood stain stays on the graphical map's floor (*unmeasured*) |
| `ISO_LAYER_REDRAWS_PER_FRAME` | 8 | Static layers built, and drawn into the canvas backend's cache, in one frame while older ones stand in |
| `ISO_LAYER_BUILD_OPS_PER_FRAME` | 1500 | Ops of the older layers standing in that one frame builds again at most, past its first build (about 2 ms on the reference fortress) |
| `SPRITE_PAGE_PX` | 1024 | Side of an atlas page of sprites, px |
| `SPRITE_TINT_CACHE` | 512 | Tinted sprite frames kept (*unmeasured*) |
| `CREATURE_RIM_LUMINANCE` | 0.07 | Relative luminance of a species colour under which its creatures are drawn with a rim (*unmeasured*) |
| `CREATURE_RIM_LIFT` | 0.45 | How far a dark creature's rim colour is moved from its species colour toward `text` (*unmeasured*) |

Glyphs and colors per thing are content.

## Extension points

- Tileset support: swap the atlas source for an image of the same glyph indices; the compositor is unchanged.
- WebGL renderer: implement `draw(cellBuffer)` with instanced quads; the compositor is unchanged. The graphical mode's draw list is backend-neutral, so a WebGL backend for it replaces `backend-canvas.ts` alone.
- Hand-drawn art: a sprite key may be served from an image instead of code; the keys and fallbacks stay.
- More views in the graphical mode (the exploded levels and the section of T-921's demo, ghosts of the levels above): further painters over the same scene.
- Multi-level view (drawing several levels at once, transparency): the compositor's step 2 already walks levels below; a mode could draw levels above at low alpha.
- Smooth camera scrolling: presentation-only interpolation of the camera between frames.
