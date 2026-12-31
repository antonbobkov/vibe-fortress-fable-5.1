# Graphical Mode

**Owner:** architecture (`render/iso/`, `render/sprites/`, `render/scene/`, `ui/graphical/`) · **Depends on:** [architecture-overview.md](architecture-overview.md), [module-interfaces.md](module-interfaces.md), [performance-budget.md](performance-budget.md), [`../02-systems/23-rendering.md`](../02-systems/23-rendering.md), [`../02-systems/24-ui-and-input.md`](../02-systems/24-ui-and-input.md)

Deepholm draws in one of two display modes, chosen in Settings: **graphics**, the default, code-drawn pixel art in a steep diagonal projection with a graphical interface, and **glyphs**, the coloured cell grid of 23 and 24. This document says where the graphical mode's code lives, which interfaces it is built on and which seams of the glyph path it hooks into. The rules it draws by are in [23 § Graphical mode](../02-systems/23-rendering.md#graphical-mode) and [24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface).

## Principles

1. **Presentation only.** Both modes read the same readers and write nothing but presentation state. Neither draws on a random stream, neither submits a command the other could not, and switching modes changes no world, no hash and no save.
2. **Glyphs stay first-class.** The glyph path is not wrapped in, slowed down by or bent around the graphical one. Every render golden and every text test passes byte for byte in glyph mode, and every graphical task proves it.
3. **One decision, two drawings.** What a tile shows (which creature is on top, which item, which state a door is in, which designation tint) is decided once, in `render/scene/`, and drawn twice: as a glyph by the compositor, as sprites by the iso renderer.
4. **One interface, two skins.** The panels, widgets, keymap, hit regions and tooltips are shared. The graphical interface draws the same cell layout with graphics; it adds pictures, never actions.
5. **Art is code.** Every sprite is drawn by code, when it is first wanted or in a moment to spare before that (§ Loading), keyed by content id, tinted by material colour, and falls back to the content row's glyph when no art exists. No image files and no new dependency.

## Module map

```
src/
  render/
    map-view.ts        DisplayMode, TilePoint, MapView, MapPainter, MapFrame   (the seams)
    map-view-glyph.ts  GlyphMapView: the glyph MapView over UiState's camX, camY, z and the map rect
    map-marks.ts       MapMark: what the UI draws on the map (boxes, ghosts, rings, previews)
    scene/             per-tile decisions shared by both modes
      scene.ts         SceneLayers: beginFrame(readers, view) and the per-tile queries
      monsters.ts      MonsterMarks: where a great beast is above, a hidden one's eyes show, a nest sits and a beavers' dam lies (both modes, the hover line)
      types.ts         SceneTerrain, SceneFluid, SceneBuilding, SceneItem, SceneCreature, SceneOverlay
      sulk.ts          the sulk a dwarf is in now, from 15's day off and its thoughts (the creatures layer, Look)
    iso/               the graphical map
      projection.ts    IsoProjection: basis, turn, world <-> view <-> screen, unproject
      camera.ts        IsoCamera: centre, level, turn, zoom, pan, clamp
      cut.ts           the cut rule: which tiles of which levels are drawn
      order.ts         draw-order keys
      draw-list.ts     DrawOp, DrawList (what a frame draws, backend-neutral)
      renderer.ts      IsoRenderer: scene + camera -> DrawList; the layer dispatch
      layers/          one file per map layer: terrain, fluids, buildings, items, plants,
                       creatures, beast-marks, effects, overlays, marks, weather (effects' part wrecks.ts: a sulk's smashed furniture)
      picking.ts       pick(px, py) -> tile or creature
      map-view-iso.ts  IsoMapView: the graphics MapView over IsoCamera and picking; writes the glyph camera back
      layer-cache.ts   static layer versions by chunk column and by chunk column and level; the layers built
      backend-canvas.ts    DrawList onto a Canvas 2D context (the browser)
      backend-raster.ts    DrawList into an RGBA buffer (tests, screenshots, goldens)
      painter.ts       IsoMapPainter: the MapPainter of graphics mode
    sprites/           the sprite atlas
      raster.ts        RGBA buffer, the lit box primitive, outlines, dithering
      keys.ts          SpriteKey grammar and the fallback chains
      registry.ts      SpriteDef and defineSprite(); the art modules register here
      art-sheet.ts     ArtSheet: draws a registered frame when it is first asked for, cut and packed on pages; the rest a step at a time
      atlas.ts         SpriteAtlas: resolves keys, finds an animation's frame, gives its pixels and its page's canvas
      measured.ts      the frame sizes of the figures cut to fit, kept in measured.json
      tint.ts          material tinting and the tinted-frame LRU (the canvas backend's tinted frames and shaded diamonds lie on `render/iso/tint-sheet.ts`'s pages)
      glyph-fallback.ts    a content row's glyph as a sprite
      appearance.ts    a creature's looks hashed from its name (shared by map sprites and portraits)
      art/             the code-drawn art, one file per batch (tiles.ts, buildings-base.ts, workshops.ts,
                       furniture.ts, items-gear.ts, items-goods.ts, items-base.ts, creatures-quadruped.ts,
                       creatures-humanoid.ts, creatures-other.ts, creatures-monsters.ts, monster-things.ts,
                       gear-layers.ts, carried.ts, plants.ts,
                       fluids.ts, effects.ts, sulks.ts, crown.ts, marks.ts, ui-icons.ts, world.ts)
  ui/
    ui-marks.ts        UiMark: what a widget is, recorded beside its cells
    graphical/         the graphical interface
      theme.ts         carved stone, iron and brass: the graphical UI's colour and bevel tokens
      painter.ts       GraphicalUiPainter: cells and UiMarks onto the canvas, its words from the atlas's lettering sheets
      widgets.ts       how each UiMark kind is drawn
      portraits.ts     portraits from appearance.ts and the dwarf layers' colours; the portrait mark's look
      body-outline.ts  the body outline's figures by body plan, drawn part by part in a tone by hit points
      feed.ts          the notification cards: a log line's card, and the feed over the map
      banner.ts        the alert moment: the raid's banner, the red edges, the raiders' tags (laid out so none meets another)
      minimap.ts       the minimap and the level gauge over the map: their cells, their pixels, their clicks
      panel-over.ts    a panel laid over the map: the rows its drawing takes, the drawing cut to them
```

`render/` never imports `ui/`. `ui/` imports `render/` as it does today. Nothing under `core/`, `systems/` or `content/` changes for the graphical mode, and no content table gains a column.

## The seams

### The cell buffer's map hole

In graphics mode the compositor does not compose the map rectangle: it fills it with the sentinel glyph `GLYPH_MAP_HOLE`. The UI then draws into the cell buffer as it does today, so a tooltip box, the tutorial's box or a confirmation dialog that covers the map replaces the hole's cells. The frame is drawn in two passes: the map painter paints the map rectangle in pixels, then the UI painter draws every cell that is not a hole. A test reading `textRows()` in graphics mode reads a hole as a space.

A box over the map that draws a picture of its own (the minimap and the level gauge, `ui/graphical/minimap.ts`) writes its frame and words as cells and leaves its picture's cells holes; the app paints the picture into them right after the map painter, before the UI painter, so whatever the UI draws over those cells (a tooltip box, a dialog) still covers it. A screen outside the fortress that draws pictures of its own does the same: the world map and the world generation preview leave their regions' cells as holes (`WorldMapView.holes`), and the Load screen its selected save's preview's cells, and the app has the screen paint them (`ui/screens/world_map.ts`'s `ScreenPictures`, through `render/world-map.ts`'s `WorldMapPicture` and the map painter's sprite atlas) after it has drawn and before the UI painter. Nothing else draws on a hole.

A panel laid over the map (24 § Fortress screen layout) is a box over the hole like these, laid out by the frame. The fortress screen reports the rows the open panel took at its last drawing (`FortressScreen.sidebarOver()`, null for a panel as tall as the view); the app hands them to the compositor (`ViewState.sidebarOver`), whose `computeLayout(cols, rows, open, overRows)` then gives the map rect every column and the sidebar the rect under the stock bar at its right edge (`Layout.over`). The fortress screen draws the panel into the map view's whole height under the bar, as beside the map, and measures it (`panelFit`: the rows its cells and records lie on, a band kept at its foot moved up); a panel short enough is cut to its rows (`fitPanel`: its records past them dropped, the cells below them given back as the compositor left them, holes). One whose rows would reach the row above the corner boxes is laid out at the cap, two rows above them (`FortressScreen.panelCap`; with no boxes, the share), and from the next composition drawn into the cap's rows (its frame's foot row kept blank) while it shows the same thing (`cut`), so its lists scroll as on a short window; one that draws past the cap's rows there (cells or records under them), or that does not scroll (`FortressScreen.scrollsWhenCut`: its lines would be lost), stands beside the map instead while it shows the same thing. A panel taller than the share is laid out at the cap the same way when it scrolls and the cap is at least `GUI_PANEL_SCROLL_MIN_ROWS` (a workshop, a category's Build list at 1920 × 1080), so the map does not move under it; otherwise it stands beside the map. Whichever place a panel takes first for a thing, it keeps while it shows that thing (`FortressScreen.placed`): one laid over that later draws past the cap is drawn cut at the cap rather than moved beside the map, and one beside the map stays beside it when its rows shrink, so the map never moves under an open panel. A panel with no list of its own that must scroll as a whole (Threats; Military's squad lines; a zone's settings other than a stockpile's) draws its lines on a scratch surface and shows the rows in view (`widgets/scrolled.ts`), its marks, clicks and tooltips with them. The boxes never move for a laid-over panel. When the rows differ from those the frame was laid out for (a panel opened, changed or grew), the app composes the frame again for them, at most twice in a frame. The iso view's rect is the map rect, so a panel laid over the map moves nothing; the panel's rect, as `IsoViewSource.panel`, is outside the view for the keyboard cursor, Look's follow and a click's reveal, as the boxes over the map (`occluded`) are.

### `MapPainter` and `MapView` (`render/map-view.ts`)

```ts
export type DisplayMode = 'glyphs' | 'graphics';

export interface TilePoint { readonly x: number; readonly y: number; readonly z: number }

/** What the app hands the map painter each frame. */
export interface MapFrame {
  readonly readers: ReaderSet;
  readonly view: ViewState;              // 23's ViewState, with the camera of the mode
  readonly rect: { x: number; y: number; w: number; h: number };   // the map rect, device px
  readonly marks: readonly MapMark[];
  readonly animMs: number;               // the presentation clock in ms; 0 with reduced motion
}

export interface MapPainter {
  readonly mode: DisplayMode;
  paint(frame: MapFrame): void;
  onEvents(events: readonly GameEvent[]): void;   // render-dirty marks, flashes
  markPaused?(tiles: readonly TileIndex[], pending: readonly GameEvent[]): void;  // a paused command's tiles and queued events: render-dirty now
}

/** The map as the fortress screen sees it, in either mode. Pixel arguments are canvas device px. */
export interface MapView {
  readonly mode: DisplayMode;
  /** The tile of the view's level under a pixel (the drawn surface), or null off the map. */
  tileAt(px: number, py: number): TilePoint | null;
  /** The tile under a cell's centre: a pointer that came without its pixel. */
  tileAtCell(col: number, row: number): TilePoint | null;
  /** The creature whose sprite is under a pixel (graphics), or null; glyph mode answers null. */
  creatureAt(px: number, py: number): EntityId | null;
  /** The pixel at a tile's top centre, or null when it is not in view. */
  screenOf(p: TilePoint): { x: number; y: number } | null;
  /** The tile at the view's centre, on the view's level. */
  centre(): TilePoint;
  centreOn(p: TilePoint, exact?: boolean): void;   // graphics frames the map unless exact (a minimap press)
  /** One step of the arrows: glyph mode moves the camera a cell; graphics a tile along the screen arrow. */
  pan(dx: number, dy: number): void;
  /** A drag by (dx, dy) px: the ground under the pointer follows it (glyph mode: whole cells). */
  panPx(dx: number, dy: number): void;
  changeZ(dz: number): void;
  zoom(delta: 1 | -1, at?: { x: number; y: number }): void;
  /** A quarter turn of the camera; glyph mode does nothing. */
  turn(delta: 1 | -1): void;
  /** The world box of the columns in view on the view's level, for follow, edge scroll and the cursor margin. */
  columns(): { x0: number; y0: number; x1: number; y1: number };
  /** A keyboard step of the map cursor in screen terms, as a world step: glyph mode (dx, dy); graphics turned. */
  cursorStep(dx: number, dy: number): { dx: number; dy: number };
  /** The `pan` steps that bring a tile at least `margin` tiles inside the view's edges; zero when it is. */
  marginPan(p: TilePoint, margin: number): { dx: number; dy: number };
  /** Look's follow: the view moves only as far as it must to keep a tile inside its middle half, and goes to its level. */
  follow(p: TilePoint): void;
  /** A tile a click opened a panel on, under the panel, past the view's left edge or near either edge: sideways to the view's middle (24 § Panels); true when moved. */
  reveal(p: TilePoint, margin: number): boolean;
}
```

The glyph `MapView` wraps today's arithmetic over `UiState.camX`, `camY` and the cell layout, so the glyph path keeps its behaviour exactly. The fortress screen reaches the map only through `MapView` (the host's `mapView()`, the mode's view): a pointer's tile is `view.tileAt(px, py)` (a pointer event carries its canvas pixel beside its cell, and `tileAtCell` answers one without), the click ladder asks `creatureAt` before the tile, the fuse zones are gathered over `view.columns()`, the cursor's scroll margin is `view.marginPan`, Look's follow `view.follow`, a panel opened by a click on the map `view.reveal` (once the frame has laid the panel out, after which the frame is composed again), and the arrows' cursor steps `view.cursorStep`. The camera's moves still go through the host (`pan`, `changeZ`, `centerOn`, `zoom`), which hands them to the view of the mode; the turn and a graphics drag go to the view itself. The graphics view's camera is the one the map painter draws with (`IsoMapPainter`'s `camera` option), and the creatures' pictures it picks from are the painter's `creatureBoxes()`: the creatures layer's boxes of the last frame (world px), placed in canvas px as the backend drew them (the frame's origin and zoom), each picked by its opaque pixels.

### The camera

`UiState.camX`, `camY` and `z` stay the saved camera, as today: the glyph view's top-left tile and its level. The graphics camera is derived from them when the mode is switched on (its centre is the glyph view's centre) and writes them back as it moves (`camX = centre.x − floor(cols / 2)`, not clamped: the glyph view clamps them when it draws, and a framed centre may lie nearer an edge than half the glyph view), so a save made in either mode opens on the same ground, and a switch keeps the centre and the level (a switch fits the grid again, since a level's least grid differs by mode, and sets the glyph camera from the centre on the new grid). `IsoMapView.centreOn` (the host's `centerOn`) frames the map, `IsoCamera.frameOn`: of the centres that keep the tile inside the view's middle half (and, with the sidebar shut or laid over the map, inside the middle three quarters of the view a panel beside the map would leave: `IsoViewSource.keepWidth`), the one nearest to filling the view with map, then the nearest the tile (23 § Graphical mode › Camera); `IsoCamera.centreOn` itself, which the tools and the picture goldens call, stays exact. A change of the whole cell grid (`IsoViewSource.grid`: a window resize, a change of Interface size) keeps the camera's centre and writes the glyph camera back on the new grid; a change of the map rect alone (the sidebar) keeps the centre too, so what the view showed in its middle stays in the middle of the map view the panel leaves. The turn and the graphics zoom are presentation state of the session: the zoom is a preference in the settings store, the turn starts at 0 on every load. Nothing new is written to a fortress save.

### `MapMark` (`render/map-marks.ts`)

Everything the fortress screen draws on the map today by writing cells (the selection box and its border, a zone rectangle with valid and blocked tiles, the room border, the depot's gaps, the building ghost, the fuse zones, the blast preview) becomes a list of marks the screen hands the painter:

```ts
export type MapMark =
  | { kind: 'box'; a: TilePoint; b: TilePoint; style: 'drawing' | 'selection' }
  | { kind: 'tiles'; tiles: readonly TileIndex[]; style: 'zone_ok' | 'zone_bad' | 'room' | 'depot_gap' | 'fuse' | 'blast' }
  | { kind: 'ghost'; at: TilePoint; building: string; orientation: number; tiles: readonly { tile: TileIndex; ok: boolean; fells: boolean }[] }
  | { kind: 'line'; tiles: readonly TileIndex[]; style: 'rune' }
  | { kind: 'cursor'; at: TilePoint }      // graphics only
  | { kind: 'hover'; at: TilePoint }       // graphics only
  | { kind: 'focus'; id: EntityId };       // graphics only: the creature Look shows, silhouetted wherever it is hidden
```

The glyph mark painter (`ui/map-marks-cells.ts`) writes exactly the cells the screen writes today, and nothing in graphics mode, where the map is not cells. The iso mark painter (`render/iso/layers/marks.ts`) draws diamonds, outlines and ghost sprites. The glyph compositor draws the map cursor from `ViewState.cursor`; in graphics mode the app hands the iso painter the screen's marks (`mapMarks()`) followed by the cursor shown, the tile under the pointer (the screen's `hoverPoint()`) and the creature Look shows, selected or followed (the screen's `focusCreature()`), as `cursor`, `hover` and `focus` marks, which the glyph mark painter never receives; the clip recorder hands the creature it follows as the `focus` mark. The renderer reads the `focus` mark into `LayerContext.focus`; the iso mark painter draws nothing for it.

### `SceneLayers` (`render/scene/`)

```ts
export class SceneLayers {
  beginFrame(readers: ReaderSet, view: ViewState): void;   // the per-frame indexes: projectiles,
                                                           // glow, tunnels, charges, stations, usage
  discovered(i: TileIndex): boolean;
  terrain(i: TileIndex): SceneTerrain;      // kind, material, finish, flags, ramp direction, variant hash
  fluid(i: TileIndex): SceneFluid | null;   // water or magma, level, active, frozen, mist, smoke, burning
  building(i: TileIndex): SceneBuilding | null;  // type, footprint offset, orientation, stage, state, material
  items(i: TileIndex): SceneItem | null;    // the top item by 23 step 5, the count, corpse/skeleton/rotten
  behind(i: TileIndex): SceneItem | null;   // the next thing by step 5 on a tile of several, drawn
                                            // behind the top one (graphics only)
  creatures(i: TileIndex): readonly SceneCreature[];   // in 23 step 6's rank order; shown first
  work(id: EntityId): SceneWork | null;     // a dwarf working its job: the pose (swing, tap, craft,
                                            // tend) and tool from the job type, the tile, the swung item
  seat(id: EntityId): SceneSeat | null;     // a dwarf on a `sit` building: eating or drinking there,
                                            // the table, else the hearth beside it
  need(id: EntityId): SceneNeed | null;     // a dwarf standing at its needs: the pose (drink, eat, warm,
                                            // huddle, chat) from 10's errand, and what it faces
  projectile(i: TileIndex): SceneProjectile | null;
  overlays(i: TileIndex): readonly SceneOverlay[];     // designation (kind, work state, priority), zone,
                                                       // usage, temperature, light, jobs, debug, tunnel
  lighting(i: TileIndex): { night: number; fog: number };
}
```

The compositor keeps its cell rules and asks `SceneLayers` every question of what: it flattens a scene tile into a glyph and two colours. The iso renderer asks the same questions and draws sprites. A rule of what is shown (the corpse beats other items, the dwarf beats the hostile, a stealthed hostile is not shown) therefore has one implementation.

### `UiMark` (`ui/ui-marks.ts`)

A widget records what it is beside the cells it writes:

```ts
export type UiMark =
  | { kind: 'panel'; rect: Rect; title?: string }
  | { kind: 'frame'; rect: Rect }
  | { kind: 'bar'; rect: Rect; value: number; max: number; tone: 'value' | 'good' | 'bad' | 'need' | 'skill'; pips?: number }   // pips: drawn as that many pips, each max / pips
  | { kind: 'button'; rect: Rect; key?: string; state: 'normal' | 'hot' | 'disabled' }
  | { kind: 'tab'; rect: Rect; active: boolean; icon?: SpriteKey }
  | { kind: 'row'; rect: Rect; selected: boolean; marked: boolean }
  | { kind: 'keycap'; rect: Rect }
  | { kind: 'icon'; rect: Rect; sprite: SpriteKey; anim?: string; over?: IconLayer[]; faded?: boolean }   // over: sprites laid on its frame, anchor to anchor, each in its own tint, before it is fitted; faded: see-through, a row that is not chosen
  | { kind: 'portrait'; rect: Rect; creature: EntityId; name: string; look: PortraitLook }   // look: a dwarf's appearance, child and helm, or a species
  | { kind: 'body'; rect: Rect; plan: string; parts: (BodyPartHealth | null)[]; at: number; of: number }   // row `at` of a body outline `of` rows tall
  | { kind: 'toggle'; rect: Rect; on: boolean; look?: 'switch' | 'lamp'; part?: boolean }   // look: none a one-cell box's socket (a wider box a switch), a slide switch, a lamp filling its cells; part: a group partly on
  | { kind: 'scrollbar'; rect: Rect; at: number; of: number }   // at: the first row in view; of: the rows in all
  | { kind: 'card'; rect: Rect; tone: 'note' | 'alert' | 'danger' | 'mood' | 'trade' }
  | { kind: 'field'; rect: Rect; focused: boolean; fill: number }   // a text field's cells; fill: its `_` cells after the value
  | { kind: 'vignette'; rect: Rect; tone: 'note' | 'alert' | 'danger' | 'mood' | 'trade'; depth: number }   // a see-through wash over the map's picture
  | { kind: 'cover'; rect: Rect }   // a box over what was drawn before it (a dropdown's open list in glyph mode): the marks before it do not show in its cells
  | { kind: 'tooltip'; rect: Rect };   // a tooltip box or, in graphics mode, a dropdown's open list: a cover drawn as a framed panel with a shadow (graphics mode writes no brackets)
```

`Surface.mark(m)` records one, a widget's own mark before the marks of what it holds (a button before its key cap), so the painter draws them in the order recorded; the glyph renderer ignores them, so the cells, and every golden, are what they were. The graphical UI painter draws a mark's graphic in its rectangle and the cells' text over it (a button's label, a row's words); a mark that stands for its cells entirely (a bar, a toggle, a scrollbar, a portrait, an icon whose key has a picture) hides them. The UI painter draws icons from the map painter's sprite atlas (`IsoMapPainter.spriteAtlas()`, built on first use; `app/game.ts` hands it over), not a second one, each fitted to its rectangle by `fitIcon` with the interface's scale (the cell's px over 16), which lets a picture grow by 1.5 at 24 px cells (24 › Marks, Icon); a portrait is drawn at its rectangle's size, rimmed only when it is more than one cell tall. Hit regions, scroll regions and tooltips stay the `Surface`'s, so every action keeps its key and its click.

The app keeps the pointer's cell and whether its primary button is held (`UiPointer`, from the pointer events it routes; none once the pointer leaves the canvas) and hands it to the UI painter with every frame: the button, tab or row under it is drawn lit, a button under a held press sunk. The picture goldens draw with no pointer. A `cover` mark draws its cells' backgrounds again over every mark drawn before it there, and those marks no longer hide or style its cells, so a dropdown's open list or a tooltip box is never struck through by a bar or a portrait under it. A `tooltip` mark is a `cover` that is also framed: before its cells it washes its shadow along its right and bottom sides, and after the marks recorded inside it (a dropdown's rows), at the first mark outside it or the last, it draws its outline and its lantern edge, so a highlighted row's brass never cuts the frame (24 › Marks, Tooltip). A `vignette` mark draws nothing over the cells: the app has the UI painter lay it over the map's picture (`underlay`) right after the map painter and before the minimap's picture, so everything drawn over the map covers it. Under the game menu, a confirmation or the text dialog over the fortress the app draws the fortress's frame first (the map painter and the UI painter as for the fortress), darkens the canvas (`dim`), then draws the dialog's frame see-through: its blank black cells outside every `panel` mark are left like holes.

A key cap is every `[k]` a label colours as a key and draws whole, the `[k]` of a dim button or menu entry, and every `[k]` drawn whole in text whose keys are not coloured: a log line or a hint (the strip, the Log panel, the feed's cards: `label`'s `caps`), Help's lines, the Jobs panel's reason, a tooltip box and a rule's title (`markKeyCaps`), whose cells keep their colours, so glyph mode is unchanged. The painter reads a cap's own cells: a five-cell cap that reads `[S-x]` is a Shift key's, and when the sprite atlas has `icon:key/shift` it hides the `S` and `-` cells, draws the sign centred over them, tinted by the colour the cap's letter takes, and draws the letter's cell as its capital's glyph a quarter cell to the left (no glyph is added to the font, and the cells, which tests read, still hold `[S-x]`); without the atlas the cap draws its cells as written. A bar's tone is the one its caller names, else `good` or `bad` by the theme colour it is drawn in, else `value`. A row is a drawn row of a list, table, tree, menu or open dropdown; a toggle is its `[■]` box, or a labor grid's one-cell `■`, its caption staying text; a `switch` toggle (every box wider than a cell: a standing order's, an overlay's, a stockpile category's or material's, a world map filter's, a Settings on-or-off value) is drawn two cells wide at its rectangle's left, the rest of its cells blank, its knob mid-way when `part` (a stockpile category's `[▪]`), and a `lamp` toggle (a labor manager cell) fills its rectangle. A toggle stands for its cells, so a key cap recorded inside them (a list's or label's reading of `[x]` as a key) is not drawn.

A panel may lay out differently in graphics mode (`surface.mode === 'graphics'`): give a portrait a 4 × 2 cell rectangle, put an icon before a row. It never drops a fact or an action that glyph mode shows, and the glyph layout is untouched.

### Map layers (`render/iso/layers/`)

`IsoRenderer` calls one function per layer file for every tile the cut shows, in 23's within-tile order, in two passes:

```ts
export type LayerPass = 'static' | 'moving';
export type TileLayerFn = (ctx: LayerContext, tile: LayerTile, pass: LayerPass) => void;
// LayerTile: the world tile and level, the view tile, the cut's mask, the world px of its top centre, its lighting steps,
//   and its fire light (`light`, in parts: how warm its pictures are drawn, `palette.lit`;
//   `floorLight`, its floor's light at its corners, laid over the floor).
// LayerContext: the scene, the readers, the atlas, the palette, the projection and turn, the view's and the lowest level,
//   the clock, the focus (the creature Look shows); sprite(tile, key, x, y, options), push(op), flat(on), moving?(),
//   materialColor(i), hasArt(key), silhouette?(frames, x, y, colour, always) (a creature's picture to silhouette over
//   the pictures in front of it; always: whatever share of it is hidden).
export type MovingTilesFn = (ctx: LayerContext) => TileSet | null;   // where a moving layer may draw this frame; null: anywhere
```

The static pass builds a chunk's cached layers (terrain, fluids' still surfaces, overlays, items, buildings, plants, then the items that lie over their tile's plant and the mark of the items a building covers; a building is drawn over its tile's items): a layer marks its flat pictures (floors, the ground, the sky, the overlays on the ground) with `flat(true)`, and the renderer keeps them in the chunk's flat layer and the rest in its standing layer, drawing every chunk's flat layer before every chunk's standing layer. The moving pass runs every frame over the tiles each layer shows (fluids, overlays, the items that cannot lie in a static layer, buildings, plants, creatures, effects, weather), and its ops are sorted into painter's order. Each entry of the renderer's moving list says where its layer may draw (every tile it would draw on; more is allowed): a `MovingTilesFn` the renderer calls once a frame before the pass (a layer with memory starts its frame there: the creatures, the effects, the weather's strikes), `'marked'` for the tiles the layer's static pass marked with `ctx.moving()` while it built the chunk (kept with the built layer, so only for what changes with a dirty mark: the buildings whose picture moves, the tiles with liquid on them for the overlays), or nothing for every tile (the overlays while `jobs` or `paths`, whose routes move every step, is on); the plants name the crops and stumps they remember and the tiles 07 grows a crop on; the fluids name the active, misty, smoky and burning tiles the readers list (`fluids.activeTiles`, `fluids.mistyTiles`, `materials.smokyTiles`, `materials.burningTiles`), every tile a reader without the lists gives; the layer is called on those of the cut's tiles alone (a block is none of them: the renderer calls the fluids' `drawBlockFire` on the blocks the static pass marked, a block alight, and the effects on a block they play on, a blast at a wall that stands), in the same order, so the list is the one the pass over every tile makes (`IsoRendererOptions.everyTile`, the tests' reference); the renderer keeps each tile's standing ops (opaque ones, and on a block every one) with their opaque boxes and draws again, among the moving ops and clipped to a tile's moving pictures' box (a sprite op's `clip`), every one of them that is drawn after those pictures and overlaps them (on the tiles of `REDRAW_REACH` in front of it, and on its own tile in a later layer). What a mover draws again (and the silhouettes over it) is kept from frame to frame while its box and its pictures, the turn, the view's level and the built layers of its level and those above are the same, so a still frame works it out once; the creatures layer keeps each dwarf's pictures while its name, age and gear are the same, and the pictures of what a creature carries while it holds the same thing. The creatures layer names, with `ctx.silhouette`, the frames of each dwarf, hostile and tame animal it draws in the moving pass, and of the focus whatever it is (`always`); for one asleep it names, instead of its body (but for the focus), its `z`'s frame (`fx:sleep_z`, at the `z`'s place, in `dwarf_asleep`, `always`), so the `z` is drawn whole over what hides it; when the things among those standing ops drawn again over it (items, buildings, plants) and the opaque standing ops of the levels drawn above it (terrain and things, on the tiles whose pictures may reach its box) hide at least `ISO_SILHOUETTE_MIN_HIDDEN` of its pixels (any, with `always`), the renderer adds a `silhouette` op right after each of them: the creature's frames, masked by that picture's sprite op, which the backends draw as the creature's covered pixels in its colour, edge whole and inside faint (`render/iso/silhouette.ts` works out the pixels once per frame pair and keeps them). One over a level above is kept until that level's moving pass, keyed just after its picture, and its box is a moving picture of that level's: the standing ops of that level in front of the picture are drawn again over it, clipped to its box. The marks layer (`drawMarks(ctx, marks)`) runs once, after every level. Each tile's lighting steps and fire light (23 › The cut) are worked out as the static pass builds its chunk: `render/iso/fire-light.ts`'s `FireLight` keeps each tile's light, by level, from the sources it finds (14's buildings tagged `hearth`, `fire` and `light`, 05's `burningTiles`), flooding it again only after the events that may move it (`IsoRenderer.onEvents`) and marking for building again (`LayerCache.markRedraw`) the chunks whose tiles' light moved and those beside such a tile; a floor's light at its corners (`FireLight.corners`, `LayerTile.floorLight`) is laid over the floor as a shaded diamond; the moving pass takes the light of the built tile it draws on. `IsoRendererOptions.fireLight` false draws the light before it (no fire light: the measurement's reference). A layer whose static pictures change on an event of its own registers a `DirtyRule` (`layer-cache.ts`'s `registerDirtyRule`) from its file; one whose pictures change with no event registers a `DirtyPoll` (`registerDirtyPoll`), which asks the readers once a frame what changed since that cache last asked: the items layer asks 13's `items.renderChangesSince(generation)` for the chunks whose loose items changed, and marks each on its own level only (`DirtyMarks.level`), while a tile's change marks its chunk column on every level; the buildings layer asks 03's packed charges. A layer whose chunk column has not changed since it was built (its level's items alone have) is built again from the kept layer: the renderer keeps where each tile's pictures before, between and after its items lie in the layer's lists and calls only the items' two static functions again. A layer that draws what an event says and the readers do not keep (a blast, a spell's true target, a lightning strike, a tree felled) registers an `EventRule` (`layer-events.ts`'s `registerEventRule`): `IsoRenderer.onEvents` hands it each batch with the renderer's scene, and the layer keeps what it heard in its memory for that renderer. What a layer's static pictures show that changes with the view and not the world (the overlays switched on, the selected zone, a designation's blink) is part of the layer's key: the renderer adds the overlays layer's `overlayKey(frame, cx, cy, k)` to each static layer's key. The creatures layer keeps a presentation memory per renderer (each creature's last tile, facing, step time, last blow from 16's `lastEngagementTick` and wound count, so it needs no events) and the sprite boxes of the frame it last drew, in world px (`creatureBoxes(scene)`), which the painter places in canvas px for the iso `MapView`'s `creatureAt`. The effects layer keeps the same kind of memory per renderer (each creature's last blow and wounds, each projectile's last place on its path and when it moved, the events heard, the stains by tile) and the effects playing; it reads blows, casts and hits from the readers, and blasts and where a support spell lands from the events. It is called twice a tile in the moving pass: its stains at the ground's place (`TileLayer.Overlay`, after the overlays, before the items, whose static pictures are drawn again over a stain as over any moving picture), the rest after the creatures. The painter loads every module under `render/sprites/art/` (`import.meta.glob`), so an art batch adds its file and touches no list.

### The sprite atlas (`render/sprites/`)

```ts
export type SpriteKey = string;   // 'tile:wall/rough', 'building:forge', 'item:short_sword', 'creature:wolf', ...

export interface SpriteDrawContext {
  readonly facing: number;       // the drawn facing: 0 (+u, the front, lower right) or 3 (−v, the back, upper right)
  readonly anim: string;
  readonly frame: number;
  readonly basis: IsoBasis;      // the terrain basis: a level −cy px tall
  readonly object: IsoBasis;     // the things' basis: a unit of height is a thing's true height
  readonly origin: Point;        // the tile corner (u = v = z = 0) in the frame: the origin of its boxes
  readonly paint?: (p: 'tinted' | 'accent' | 'glow') => SpritePaint;   // the layer pixels go to; absent outside the atlas
}

export interface SpriteDef {
  readonly key: SpriteKey;
  readonly size: { w: number; h: number };        // px at scale 1
  readonly anchor: { x: number; y: number };      // the tile's top centre within the frame
  readonly facings: 1 | 2;                         // 1: one drawing facing right; 2: a front and a back drawing
  readonly frames: Readonly<Record<string, number>>;   // animation name -> frame count ('idle': 2, 'walk': 4)
  readonly tint: 'material' | 'species' | 'none';  // neutral greys coloured at draw time, or drawn in colour
  draw(r: Raster, ctx: SpriteDrawContext): void;
}

export function defineSprite(def: SpriteDef): void;    // an art module calls this at import

export class SpriteAtlas {
  static build(registry: Registry, palette: Palette, factory: CanvasFactory | null,
               options: { masks: readonly GlyphMask[]; art?: ArtSheet; sprites?: SpriteRegistry; pagePx?: number }): SpriteAtlas;   // draws nothing yet
  resolve(key: SpriteKey): ResolvedSprite;             // the fallback chain, cached
  frame(s: ResolvedSprite, anim: string, t: number, facing: number): FrameRef;   // drawn now if it has not been
  pageOf(ref: FrameRef): CanvasLike;                   // its page's canvas, with the frame on it
  *ahead(): Generator<void>;                           // the frames nobody has asked for, one at each step
}
```

A sprite is drawn in the facings it is drawn in and mirrored for the rest. In the steep diagonal +u and +v mirror each other, so a two-facing sprite draws facing 0 (+u, its front, toward the lower right) and facing 3 (−v, its back, toward the upper right); facing 1 (+v) is facing 0 mirrored and facing 2 (−u) is facing 3 mirrored. A one-facing sprite draws one picture facing right, which the facings to the left (1 and 2) mirror. A picture whose faces are lit by side keeps the light on the screen's left: a two-facing sprite's mirror is drawn again with its side lights swapped, a one-facing sprite (a symmetric thing) is shown as drawn in every facing. A workshop's piece, whose parts lie in the same places in both, makes that mirror while it is drawn (the side faces' pixels in both lights, `litSwapped`) and replays it when it is asked for next, as the sheet does, so the workshops, most of the atlas's mirrors, are not drawn twice; a mirror asked for out of that order is drawn afresh, to the same pixels.

`SpriteAtlas.build` takes the glyph set's design masks (`masks`: the glyph atlas's `glyphMasks()` in the browser, `fontGlyphMasks` over the bundled font in Node) for the glyph fallback, and a canvas factory for the pages' canvases, which is `null` in Node, where the raster backend reads the pages' bytes. `sprites` (the game's registry by default) and `pagePx` (`SPRITE_PAGE_PX` by default) are for tests. A frame is drawn in the projection's own basis type (`SpriteBasis` is `IsoBasis`), with the terrain basis, the things' basis and the screen point of the tile's corner in the frame, from which its boxes are drawn.

An `ArtSheet` holds the pictures. It draws a frame, with its relit mirror where it has one, the first time the frame is asked for, and keeps it; a drawing reads nothing but its arguments, so the pixels are the same whenever it is made, and only their place on the pages is not. A sheet can be drawn on before there is an atlas, which needs the content: the atlas is given it (`art`), with what it has. `ArtSheet.rest` draws what is left a frame at a step: what every hall shows first (the tiles, fluids, icons, plants, the dwarves and their gear, items, buildings), the creatures last. A new sprite needs nothing for this.

The pages are `SPRITE_PAGE_PX` square, the cuts packed as they come, each on the shelf that fits it closest with a pixel between neighbours, as many pages as the art fills. A page's canvas is made when the canvas backend first draws from it, and what was drawn on the page since is put on it, in one box, when a frame among that is drawn from (`pageOf`); all of it when everything has been drawn. The pages hold each frame cut to what it draws: every layer of a frame (tinted, accent, glow) is packed as the bounds of its drawn pixels, and its `FrameRef` keeps the whole frame's size and anchor (its sprite's) and names where that cut lies in the frame as shown (`cut`, mirrored with the frame). Whatever places or measures a frame by its size and anchor (the draw list's bounds, the creatures' picking boxes, the layers' rise and reach tests) is unchanged by the cut; the backends draw a layer's cut at its place in the frame (`packedPixels`, which the tint cache tints too), `layerPixels` answers one layer at the whole frame's size, and `pixels` the whole picture with its layers, which the interface's icons and the world map's pictures draw from.

Keys are `<namespace>:<id>`, the namespace any lower-case word (hyphens allowed): the art batches' part keys (`dwarf:`, `gear:`, `skeleton:`) are keys as valid as the content keys, but only the four content namespaces (`creature`, `item`, `building`, `plant`) have chains; any other key (`tile:`, `fx:`, `icon:`, the shared keys themselves, the part keys) is the key alone. Keys follow content ids. The chain of `keys.ts` resolves a key to the most specific sprite that exists: `creature:<id>` → `body:<body plan>` → the glyph; `item:<id>` → `item-cat:<category path, longest first>` → `item:generic` → the glyph; `building:<id>` → `building-tag:<function tag>` → the glyph; `plant:<id>` → `plant-kind:<kind>` → the glyph. Tiles (`tile:<kind>/<finish>`) always have art; a tile picture of a material is refined by its material id, then its class, then the base key (`tile:wall/rough/hematite` → `tile:wall/rough/ore` → `tile:wall/rough`; `refinedTileKeys` in `art/tiles.ts`), the terrain layer choosing once per base key and material. So a new content row shows at once, as its glyph on a small plinth in its colour, and gains art when an art module registers its key; no table changes.

### Loading

The figures that are cut to fit (the humanoids, a dwarf's layers, their gear, the odder beasts) have the least frame that holds every one of their frames. Finding it means drawing them all, so it is kept in `render/sprites/measured.json` and read from there; `test/unit/render/sprites/measured.test.ts` measures every one again and fails when the table is not what they measure, and with `DEEPHOLM_GOLDEN_UPDATE=measured` it writes the table. A figure the table does not have yet is measured as the art is read in.

Glyph mode loads none of the graphical mode's drawing: the art modules, the iso renderer and its layers, and the map painter and its view are evaluated only when graphics mode is first wanted. `app/game.ts` names them by type alone; `app/graphics-kit.ts` imports them and hands its classes (`IsoMapPainter`, `IsoMapView`, `GraphicalUiPainter`) to `app/graphics-slot.ts` when it is evaluated, and `loadGraphics()` imports it dynamically, so the release build carries it as a part of its own ([architecture-overview.md](architecture-overview.md) § The parts of the page). The interface painter alone comes with the first load too, since the main menu is drawn with it before the art has come. A switch to graphics before the kit has loaded starts the load and goes on drawing glyphs; when the kit has come the switch is made if graphics mode is still the setting, and the frame is drawn. A picture is drawn when a frame first wants it: a hall's first picture wants about a hundred of the ten thousand there are. The rest are drawn beforehand where there is time: on the menu while the game is still on its way (`launch.ts`), and in the game at the end of each frame, until the frame has taken `ART_FRAME_MS` (`Game.drawArtAhead`); a frame that has taken longer draws none, and nothing waits for them. The pictures lie on one sheet for the page (`GraphicsKit.art`). Each is drawn once and kept: over a switch to glyphs and back, and a change of the palette, whose colours the atlas reads again. The game draws glyphs until its settings are loaded (`Game.loadSettings`): a player with nothing stored gets the default display, graphics, and a stored display is kept. A launch whose settings (or a test build's `?display=graphics` or `?display=settings`) start it in graphics mode waits for the kit before its first frame (`Game.displayReady()`), the front's menu standing over it until then, so the first screen is drawn in graphics and never in glyphs first. A switch to graphics makes the atlas and puts one picture on a page's canvas before the first frame in graphics, so a page that can make no canvas keeps the glyph display whole. If the load or the atlas fails the display stays glyphs, the setting goes back to glyphs (not saved, so the next launch tries again) and the log, or the main menu, says so, with why and what to do when it is the load that failed; the next switch tries again.

What the glyph path itself uses of the graphical mode is free of art: the portraits' marks and colours (`ui/graphical/portraits.ts`, its colours from `render/sprites/appearance.ts`), the world map's sprite keys (`render/sprites/world-keys.ts`, which `art/world.ts` draws), the sprite key grammar and the raster's primitives. The species' portraits draw from the sprites the art registered, which graphics mode, the only mode that draws them, has loaded. A test or a tool that wants graphics at once imports `app/graphics-kit.ts` itself (the screenshot tool does); a unit test walks the static imports of the entry point and of the game and fails on any art module, the map painter or a layer among them.

### Draw lists and backends

`IsoRenderer.build(frame) → DrawList` is pure: from the scene, the camera and the atlas it lists sprite blits, diamond fills (a filled diamond may carry a `shade`, its opacity at its four corners blended across it: a lit floor's light, made by `draw-list.ts`'s `shadeOf` so equal shades are one object, drawn pixel by pixel by `shadeAlpha` in both backends, the canvas backend blitting its pixels from the tint sheet's pages, where they are written before a layer draws as its tinted frames are, or from a kept canvas of their own when the pages have no room), lines and silhouettes in painter's order, with the static part grouped into layers keyed by `(chunk, level, turn, light, view level)`, two per chunk (its flat pictures and its standing ones), and a version that the render-dirty marks bump: a chunk column's marks move it on every level, a chunk's own marks (an item laid down or lifted) on its level alone. A sprite op may carry a `clip`, the world px box it is drawn within, every layer of its frame (a static picture drawn again over a moving one). Ops are placed in world px at zoom 1 (the projection's pixels, no camera); the list carries the camera's origin and zoom, so a static layer's ops survive a pan or a zoom. A sprite op draws its frame tinted, then the frame's accent layer tinted by the tile's light alone and its glow layer as it is (23 › The sprite atlas). `backend-canvas.ts` executes a list on the canvas and caches each static layer as an offscreen canvas until its version moves (a new version with the same bounds is drawn again only within the box of the ops that changed); it draws the frame at zoom 1 into a canvas of the view and blits it once, scaled at a zoom above 1 (`backend-composite.ts`), keeping the base of the background and the static layers from frame to frame (a base layer patched to a new version is drawn again within the box its pixels changed in; a pan out of the base's canvas moves the pixels the new place shares on its own canvas and draws only the strips that came into it, each from the background and every layer over it as a changed box is; the base is drawn again whole only when many layers' boxes, by count or by more than half its area, changed at once; the cells of the moving pictures that a later level's layer may cover are drawn again each frame over a low base (the background and the layers of the levels up to the lowest with such pictures, kept as the base is), each later layer only in those of them its ops' boxes reach (the 8 px blocks of its bounds they reach, worked out once a layer's ops), and drawn whole within the cells' box when many of them it reaches, or, when those cells cover much of the frame, the base stops at the first level with moving pictures; a frame at the same place as the last, drawn the same way, is drawn over the last frame's canvas, only the 8 px cells that the boxes of the moving pictures that changed (each the box of the pixels it can draw, its frame's packed cuts within its clip, `draw-list.ts`'s `inkBoundsInto`, not its frame's whole box), of the base's changes and of the layers over the base that changed reach drawn again, under one clip, copied from the base where no buried picture reaches; silhouettes, tinted frames (`tint-sheet.ts`), and a creature's layers (a run of whole sprites at full opacity anchored at one place) drawn as one, lie side by side on a few shared page canvases, `canvas-pages.ts`, kept while the same picture is drawn again and made before the frame draws from them); a list built while the renderer holds a view (`IsoRendererOptions.paced`, the painter's: a turn or a level change whose layers are being built) carries the layers built that frame as `pending`, which the canvas backend draws into its cache over the next frames, a budget of ops a frame, finishing each frame's drawing there; the painter tells the renderer whether it is still drawing them (`IsoFrame.behind`, the backend's `behind`). A paced frame that goes on building layers whose ops ask for tinted frames it has not seen asked for lists those ops as `warm`, which the canvas backend makes the tinted frames of in that frame, so a layer built over several frames does not make them all in the frame it is first drawn. The renderer and the composer keep what they work out each frame (the moving ops' keys, the drawn ops' boxes and hashes, the cells) in arrays and buffers reused from frame to frame, so a frame makes few objects. A held view's frames list what the renderer last listed, as it was (no moving pass). A renderer made with `ahead` (the painter's) builds, in the frames whose view is settled (from the second in a row), the layers of the views a level up and down that have no layer of their place, within a budget a frame, and lists them as the frame's `ahead` (an empty list once both are built): the canvas backend draws them into its keeping in those frames, and when their view's list is handed over as `next`, draws the ones it has not yet first; a layer built whose pictures are those of the layer last built for its chunk, level and turn shares that layer's lists and key (a level's layers below the view are mostly the same from the levels next to it), so the backend draws nothing for it. Once every layer is built and drawn the list carries the new view's list as `next`: the backend makes its tinted frames and, at a zoom above 1, its base ahead, then the renderer hands it again (`nextShows`, the last handing) and the backend puts its creatures' runs on their pages and draws a frame from it ahead, the base and the frame a few steps a frame, weighed by time on the game's clock (T-1051); the view stays held until the backend is no longer behind, so the frame that shows the new view draws only what moved since; the backend keeps its layer canvases within a cap of bytes, least recently used out. A list built on a lightning flash's stroke frame carries `flash`, the outdoor pictures (each outdoor ground tile's diamond, and the box of its standing and moving pictures); each backend adds the picture it drew within them over itself, channels × (1 + `ISO_FLASH_GAIN`) clamped (`draw-list.ts`'s `flashMask` and `flashed`): the composer cuts them from a copy of its frame canvas and adds it over the frame's blit (`lighter`), leaving the frame canvas as it was for the next frame; the reference path and the raster backend brighten the pixels drawn. `backend-raster.ts` executes it into an RGBA buffer with no canvas, which is how the unit tests, the picture goldens and `npm run screenshot -- --display graphics` draw the graphical map in Node (its `--screen` picture draws the whole game on a raster canvas, `app/raster-canvas.ts`, the map through `backend-canvas.ts` as in the browser; the interface's unit tests and picture goldens draw on the same raster canvas). A list names the steady light it is drawn in (`light`, `src/render/iso/light.ts`); while the light passes to another it carries the same view's list in that one and its share (`over: { list, share }`), which every backend lays over the first whole, and while the view is made ready for it, that light (`toward`).

### The dress of a place (`render/scene/dress.ts`)

What a tale's place is dressed with (27 § The tale, *The place*) is a reader of its own, `'dress'`: things by tile, those that move, its lights, and which walls are a hill's outside. Only a tale's readers have it, so the hall asks once a frame whether it is there and draws as before. `layers/dress.ts` draws it between the overlays and the items; its lights go into `fire-light.ts` beside the buildings'. Trees, shrubs, water and rock are not dress: they stand in the wider map the tale shows, and the ordinary layers draw them.

## Who may change what

| Area | Files | Owned by |
|---|---|---|
| The mode setting, the painter switch, the hole | `ui/settings.ts`, `ui/screens/settings.ts`, `render/map-view.ts`, `render/cellbuffer.ts` (the sentinel), `render/renderer.ts` (skip holes), `app/game.ts`, `app/main.ts` | the mode-setting task |
| Projection, camera, cut, order | `render/iso/{projection,camera,cut,order}.ts` | the projection task |
| The atlas core | `render/sprites/{raster,keys,registry,atlas,tint,glyph-fallback}.ts`, the sheet script | the atlas task |
| Scene decisions | `render/scene/*`, `render/compositor.ts`, `render/things.ts`, `render/environment.ts`, `render/debug-overlays.ts` | the scene task |
| Map marks | `render/map-marks.ts`, `ui/map-marks-cells.ts`, the drawing section of `ui/screens/fortress.ts` | the marks task |
| UI marks | `ui/ui-marks.ts`, `ui/surface.ts`, `ui/widgets/*` | the UI marks task |
| One map layer | `render/iso/layers/<layer>.ts` | that layer's task |
| One art batch | `render/sprites/art/<batch>.ts` | that batch's task |
| One screen's graphical layout | that screen's or panel's file under `ui/` | that screen's task |

Constants: the projection task appends the graphical mode's projection constants at the end of `render/constants.ts`; the atlas task inserts the sprite constants directly after `ATLAS_COLOR_CACHE`. A later task adds its constants to the block of its own area.

## Testing

- **Glyph mode is the regression guard.** Every task of the graphical mode leaves every file under `test/golden/` byte-identical and every text test green, unless its work file says a golden moves.
- **Unit tests** run the pure parts in Node: projection round trips, the cut rule, picking, draw-order keys, the fallback chains, the atlas's packing, the scene's decisions against the compositor's.
- **Picture goldens** (`test/golden/iso/iso-<name>.json`): the hash of the RGBA buffer `backend-raster.ts` draws for a fixed save, ticks played, camera, turn and level, and a PNG written under `out/golden-iso/` for the reviewer to look at (a view that fails writes its PNG there too). The scenes (the surface, the halls, a raid, on the played and the reference fixtures) are drawn at the four turns and two zooms with every layer; the list is in [testing-strategy.md](../process/testing-strategy.md) § Golden tests. They change only through `npm run golden:update -- iso-<name>`.
- **E2E** runs the real app with `?display=graphics` and asserts through the hook's `isoView()` (camera, turn, level, the tile at a pixel) and the readers, as glyph e2e asserts through `cells()`.
- **The playground** (`02-systems/24-ui-and-input.md` § Playground, `?playground` or the main menu's `Playground`) is where the look of buildings, materials, dug rooms, levels, turns, zooms, the hours and the seasons is tried by hand in either mode: a site with no creatures whose tools act at once and for free, and that is never saved. It is a tool for looking, not a test; what it shows that should hold is pinned by a picture golden.
- **No sweep.** The graphical mode changes no rule; a task shows it touched nothing under `core/`, `systems/` or `content/` and that the world hashes did not move.
