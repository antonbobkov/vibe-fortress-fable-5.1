/**
 * The world-map compositor.
 *
 * `02-systems/01-world-generation.md` § Player-facing behavior: "the map drawn with biome glyphs
 * and colors; rivers as blue lines; civilization homes as their glyphs; the cursor moves by
 * keyboard or mouse … the filter panel highlights matching regions". The biome glyph and color
 * are the `glyph`/`color` columns of `regions-biomes-and-traits.md` ("`glyph`/`color` for the
 * world map"); a home is its civilization row's `glyph`/`color`; the wireframe of
 * `ui-screens/menus-and-world.md` § World map draws rivers "in blue" and the cursor on its region.
 *
 * A river region draws `~` in `blue` over its biome; a region the filter rejects is dimmed one
 * step; the cursor has its own colours, the region's glyph in `black` on `world_cursor`, whatever
 * the biome, and blinks with the designation blink (23 § Animation) unless motion is reduced.
 * docs/04-implementation/ui-screens/menus-and-world.md § World map.
 *
 * Graphics mode (24 § Graphical interface › Screens outside the fortress): the screen asks for the
 * map rectangle as holes (`WorldMapView.holes`), and {@link WorldMapPicture} paints the regions into
 * them as pictures of the sprite atlas (`render/sprites/art/world.ts`) before the interface's
 * painter draws the other cells: each region its biome's ground, its river's halves toward its
 * inflow and outflow edges and its lake over it, then a civilization's home or a ruin; a region the
 * filter rejects dimmed one step as its glyph is; the cursor a thick `world_cursor` frame. Under the colorblind
 * palette a biome whose colour row has a colorblind colour (`grass_green`) has its ground recoloured
 * so that its most common colour is that colour, every other pixel moved by the same ratio.
 */

import type { Registry } from '@core/registry';
import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import type { WorldMap } from '@systems/worldgen';
import { glyphChars } from './atlas';
import { GLYPH_MAP_HOLE, type Cell, type CellBuffer, type Rect } from './cellbuffer';
import { blue, green, Palette, red, type Rgb } from './palette';
import type { SpriteAtlas } from './sprites/atlas';
import { hash01, Raster } from './sprites/raster';

interface BiomeRow {
  readonly id: string;
  readonly glyph: string;
  readonly color: string;
}

interface CivRow {
  readonly id: string;
  readonly glyph: string;
  readonly color: string;
}

export interface WorldMapView {
  /** The region at the rectangle's top-left cell. */
  readonly camX: number;
  readonly camY: number;
  readonly cursor: { readonly x: number; readonly y: number } | null;
  /** When given, regions it rejects are dimmed. */
  readonly matches?: (regionId: number) => boolean;
  /** The presentation clock in `FLUID_ANIM_MS` periods (23 § Animation); omitted is 0. */
  readonly animFrame?: number;
  /** The Reduced motion setting: the cursor does not blink. Omitted is false. */
  readonly reducedMotion?: boolean;
  /** A region where a fortress ended (T-690): drawn with the ruin mark. Omitted: none. */
  readonly ruined?: (regionId: number) => boolean;
  /** Graphics mode: the rectangle is left as map holes, which {@link WorldMapPicture} paints. Omitted is false. */
  readonly holes?: boolean;
}

/** The world map cursor's background (`glyphs-and-colors.md` § State and UI colors). */
export const WORLD_CURSOR_COLOR = 'world_cursor';

/** The river glyph and color. */
export const WORLD_RIVER_CHAR = '~';
export const WORLD_RIVER_COLOR = 'blue';

/** How much of `world_cursor` the graphics cursor's fill lays over its region. */
export const WORLD_CURSOR_FILL = 0.3;

/** The ruin mark (T-690): a region where a fortress ended. */
export const WORLD_RUIN_CHAR = 'Ω';
export const WORLD_RUIN_COLOR = 'magenta';

export class WorldMapCompositor {
  private readonly biomes = new Map<string, { glyph: number; fg: Rgb }>();
  private readonly civs: { id: string; glyph: number; fg: Rgb }[] = [];
  private readonly black: Rgb;
  private readonly river: { glyph: number; fg: Rgb };
  private readonly ruin: { glyph: number; fg: Rgb };
  private readonly fallback: Rgb;
  private readonly cursorBg: Rgb;
  private picture: WorldMapPicture | null = null;
  /** Each biome's colour row and that row's colour in the plain palette, for the colorblind ground. */
  private readonly grounds: ReadonlyMap<string, GroundColour>;

  constructor(
    registry: Registry,
    private readonly palette: Palette,
  ) {
    const chars = glyphChars(registry);
    const index = (ch: string): number => {
      const at = chars.indexOf(ch);
      return at < 0 ? chars.indexOf('?') : at;
    };
    this.fallback = palette.color('gray');
    const color = (id: string): Rgb => (palette.has(id) ? palette.color(id) : this.fallback);
    const biomes = registry.table<BiomeRow>('biomes');
    for (const id of biomes.ids()) {
      const row = biomes.byId(id) as BiomeRow;
      this.biomes.set(id, { glyph: index(row.glyph), fg: color(row.color) });
    }
    this.grounds = groundColours(registry);
    const civs = registry.table<CivRow>('civilizations');
    for (const id of civs.ids()) {
      const row = civs.byId(id) as CivRow;
      this.civs.push({ id, glyph: index(row.glyph), fg: color(row.color) });
    }
    this.black = palette.color('black');
    this.cursorBg = color(WORLD_CURSOR_COLOR);
    this.river = { glyph: index(WORLD_RIVER_CHAR), fg: color(WORLD_RIVER_COLOR) };
    this.ruin = { glyph: index(WORLD_RUIN_CHAR), fg: color(WORLD_RUIN_COLOR) };
  }

  /** A biome's glyph and color, for the legend. */
  biomeCell(biome: string): Cell {
    const b = this.biomes.get(biome);
    return b === undefined ? { glyph: 0, fg: this.fallback, bg: this.black } : { glyph: b.glyph, fg: b.fg, bg: this.black };
  }

  /** The river's glyph and color, for the legend. */
  riverCell(): Cell {
    return { glyph: this.river.glyph, fg: this.river.fg, bg: this.black };
  }

  /** A civilization's home's glyph and colour, for the legend; null for a civilization the table does not have. */
  civCell(civ: string): Cell | null {
    const c = this.civs.find((row) => row.id === civ);
    return c === undefined ? null : { glyph: c.glyph, fg: c.fg, bg: this.black };
  }

  /** The ruin mark's glyph and color, for the legend. */
  ruinCell(): Cell {
    return { glyph: this.ruin.glyph, fg: this.ruin.fg, bg: this.black };
  }

  /**
   * The cell of one region, before the cursor and the filter: a civilization's home, else the ruin
   * mark on a region where a fortress ended (T-690), else a river, else the biome.
   */
  regionCell(world: WorldMap, id: number, ruined = false): Cell {
    const region = world.regions[id];
    if (region === undefined) return { glyph: 0, fg: this.black, bg: this.black };
    for (const civ of this.civs) {
      if (world.civHomes[civ.id as keyof WorldMap['civHomes']] === id) return { glyph: civ.glyph, fg: civ.fg, bg: this.black };
    }
    if (ruined) return this.ruinCell();
    if (region.river !== null) return { glyph: this.river.glyph, fg: this.river.fg, bg: this.black };
    const biome = this.biomes.get(region.biome);
    if (biome === undefined) return { glyph: 0, fg: this.fallback, bg: this.black };
    return { glyph: biome.glyph, fg: biome.fg, bg: this.black };
  }

  /** Graphics mode: paint the regions of a frame into the holes `compose` left (`holes`). */
  paintPicture(target: WorldPictureTarget, frame: WorldPictureFrame): void {
    this.picture ??= new WorldMapPicture(this.palette, this.grounds);
    this.picture.paint(target, frame);
  }

  /** The cursor over a region's cell: its glyph in black on the cursor colour, whatever the biome. */
  cursorCell(cell: Cell): Cell {
    return { glyph: cell.glyph, fg: this.black, bg: this.cursorBg };
  }

  /** The designation blink (23 § Animation): the cursor shows on the clock's first phase, or always with reduced motion. */
  private cursorShown(view: WorldMapView): boolean {
    return view.reducedMotion === true || ((view.animFrame ?? 0) & 1) === 0;
  }

  compose(cells: CellBuffer, rect: Rect, world: WorldMap, view: WorldMapView): void {
    if (view.holes === true) {
      for (let row = 0; row < rect.rows; row += 1) {
        for (let col = 0; col < rect.cols; col += 1) cells.set(rect.col + col, rect.row + row, GLYPH_MAP_HOLE, this.black, this.black);
      }
      return;
    }
    for (let row = 0; row < rect.rows; row += 1) {
      for (let col = 0; col < rect.cols; col += 1) {
        const x = view.camX + col;
        const y = view.camY + row;
        if (x < 0 || y < 0 || x >= world.size || y >= world.size) {
          cells.set(rect.col + col, rect.row + row, 0, this.black, this.black);
          continue;
        }
        const id = y * world.size + x;
        let cell = this.regionCell(world, id, view.ruined?.(id) === true);
        if (view.matches !== undefined && !view.matches(id)) {
          cell = { glyph: cell.glyph, fg: this.palette.dim(cell.fg, 1), bg: this.palette.dim(cell.bg, 1) };
        }
        if (view.cursor !== null && view.cursor.x === x && view.cursor.y === y && this.cursorShown(view)) {
          cell = this.cursorCell(cell);
        }
        cells.setCell(rect.col + col, rect.row + row, cell);
      }
    }
  }
}

// ---------- graphics mode: the regions as pictures ----------

/** The side of a world picture in px (`render/sprites/art/world.ts`). */
const WORLD_PICTURE_PX = 16;

/** The region pictures kept, each at the cell size: every region in view, dimmed and not. */
const WORLD_PICTURE_CACHE = 2048;

/** A biome's colour row (`biomes.color`) and the row's colour in the plain palette. */
export interface GroundColour {
  readonly row: string;
  readonly plain: Rgb;
}

/** Each biome's colour row and that row's colour in the plain palette, by biome id. */
export function groundColours(registry: Registry): Map<string, GroundColour> {
  const plain = new Palette(registry);
  const biomes = registry.table<BiomeRow>('biomes');
  const out = new Map<string, GroundColour>();
  for (const id of biomes.ids()) {
    const row = biomes.byId(id) as BiomeRow;
    if (plain.has(row.color)) out.set(id, { row: row.color, plain: plain.color(row.color) });
  }
  return out;
}

/** What a region shows in graphics mode: its ground, its river's halves, its lake, and what stands on it. */
export interface RegionPicture {
  /** `world:<biome>`. */
  readonly ground: string;
  /** The ground mirrored, by a hash of the region, so wide stretches of one biome do not read as a grid. */
  readonly mirrored: boolean;
  /** `world:river/<class>/<edge>` for each inflow and the outflow edge, in edge order. */
  readonly river: readonly string[];
  /** A lake: the region has one, or its river ends in one. */
  readonly lake: boolean;
  /** `world:home/<civ>` on a civilization's home, else `world:ruin` where a fortress ended, else null. */
  readonly standing: string | null;
}

/** The cells of a picture: which region each cell of a rectangle shows, the cursor's cell, the filter. */
export interface WorldPictureFrame {
  readonly world: WorldMap;
  /** The rectangle in cells, whose cells the screen left as holes. */
  readonly rect: Rect;
  /** The region a cell of the rectangle shows (`col`, `row` from its top left), or −1 for none (off the world: black). */
  readonly regionAt: (col: number, row: number) => number;
  /** When given, the regions it rejects are dimmed one step. */
  readonly matches?: (regionId: number) => boolean;
  readonly ruined?: (regionId: number) => boolean;
  /** The cursor's cell in the rectangle, framed in `world_cursor`; null for none. */
  readonly cursor: { readonly col: number; readonly row: number } | null;
  /** The cursor's light fill shows: the designation blink's first phase, or always with Reduced motion. Omitted is true. */
  readonly cursorLit?: boolean;
}

/** Where a picture is painted: the canvas, the cell size, the sprite atlas, offscreen canvases. */
export interface WorldPictureTarget {
  readonly ctx: Ctx2D;
  readonly cellPx: number;
  readonly sprites: () => SpriteAtlas;
  readonly createCanvas: CanvasFactory;
  /** The interface's letters and each character's place in them, for a picture that writes on itself (`far-map.ts`). */
  readonly letters?: PictureLetters;
}

/** The interface's lettering (23 › Atlas), for words painted on a picture. */
export interface PictureLetters {
  readonly cellPx: number;
  sheet(fg: Rgb): unknown;
  sourceX(glyph: number): number;
  index(ch: string): number;
}

const EDGE_ORDER = ['n', 'e', 's', 'w'] as const;

/** A region's picture in graphics mode (24 § Graphical interface › Screens outside the fortress). */
export function regionPicture(world: WorldMap, id: number, ruined = false): RegionPicture | null {
  const region = world.regions[id];
  if (region === undefined) return null;
  const river: string[] = [];
  const r = region.river;
  if (r !== null) {
    for (const edge of EDGE_ORDER) if (r.inflow.includes(edge) || r.outflow === edge) river.push(`world:river/${r.class}/${edge}`);
  }
  let standing: string | null = null;
  for (const [civ, home] of Object.entries(world.civHomes)) if (home === id) standing = `world:home/${civ}`;
  if (standing === null && ruined) standing = 'world:ruin';
  return {
    ground: `world:${region.biome}`,
    mirrored: hash01(9173, id) < 0.5,
    river,
    lake: region.lake || (r !== null && r.outflow === null),
    standing,
  };
}

/**
 * The world map in graphics mode: it paints the regions of a frame's rectangle as pictures. The
 * rectangle's picture is kept and painted again as it was until a cell of it shows something else
 * (the view moved, the filter changed, the cell size); the cursor's frame is drawn over it each time.
 */
export class WorldMapPicture {
  private readonly cells = new Map<string, Raster>();
  private view: { canvas: CanvasLike; key: Int32Array; cell: number; world: WorldMap; cols: number; rows: number; colorblind: boolean } | null = null;
  /** The cursor's fill colour as a 1 × 1 see-through canvas. */
  private fillDot: { colour: Rgb; canvas: CanvasLike } | null = null;

  constructor(
    private readonly palette: Palette,
    /** Each biome's colour row, by biome id: a ground whose row the palette in effect recolours is recoloured with it. */
    private readonly grounds: ReadonlyMap<string, GroundColour> = new Map(),
  ) {}

  /** The colour a region's ground is recoloured to under the palette in effect, or null when it keeps its own. */
  private groundColour(ground: string): Rgb | null {
    const g = this.grounds.get(ground.startsWith('world:') ? ground.slice('world:'.length) : ground);
    if (g === undefined || !this.palette.has(g.row)) return null;
    const now = this.palette.color(g.row);
    return now === g.plain ? null : now;
  }

  /** One region's picture at a cell size, dimmed one step or not, composed from the atlas. */
  regionRaster(atlas: SpriteAtlas, picture: RegionPicture, cell: number, dim: boolean): Raster {
    const recolour = this.groundColour(picture.ground);
    const key = `${picture.ground}|${picture.mirrored ? 1 : 0}|${picture.river.join(',')}|${picture.lake ? 1 : 0}|${picture.standing ?? ''}|${dim ? 1 : 0}|${cell}|${recolour ?? ''}`;
    const hit = this.cells.get(key);
    if (hit !== undefined) {
      this.cells.delete(key);
      this.cells.set(key, hit);
      return hit;
    }
    const pixels = (k: string): Raster => {
      const sprite = atlas.resolve(k);
      return atlas.pixels(atlas.frame(sprite, 'idle', 0, 0));
    };
    const base = new Raster(WORLD_PICTURE_PX, WORLD_PICTURE_PX);
    const drawn = pixels(picture.ground);
    const ground = recolour === null ? drawn : recoloured(drawn, recolour);
    base.draw(picture.mirrored ? ground.flipped() : ground, 0, 0);
    for (const k of picture.river) base.draw(pixels(k), 0, 0);
    if (picture.lake) base.draw(pixels('world:lake'), 0, 0);
    if (picture.standing !== null) base.draw(pixels(picture.standing), 0, 0);
    const out = new Raster(cell, cell);
    for (let y = 0; y < cell; y += 1) {
      const sy = Math.min(WORLD_PICTURE_PX - 1, Math.floor((y * WORLD_PICTURE_PX) / cell));
      for (let x = 0; x < cell; x += 1) {
        const sx = Math.min(WORLD_PICTURE_PX - 1, Math.floor((x * WORLD_PICTURE_PX) / cell));
        const { c, a } = base.get(sx, sy);
        // Ground is opaque; a pixel nothing covers (a sprite with no art) stays black.
        out.set(x, y, a > 0 ? (dim ? this.palette.dim(c, 1) : c) : 0);
      }
    }
    this.cells.set(key, out);
    if (this.cells.size > WORLD_PICTURE_CACHE) {
      const oldest = this.cells.keys().next().value;
      if (oldest !== undefined) this.cells.delete(oldest);
    }
    return out;
  }

  /** Paint a frame's regions into its rectangle, then the cursor's frame and fill. */
  paint(target: WorldPictureTarget, frame: WorldPictureFrame): void {
    const cell = target.cellPx;
    const { rect } = frame;
    if (rect.cols <= 0 || rect.rows <= 0 || cell <= 0) return;
    // What each cell shows: its region, dimmed or not, ruined or not; −1 off the world.
    const key = new Int32Array(rect.cols * rect.rows);
    for (let row = 0; row < rect.rows; row += 1) {
      for (let col = 0; col < rect.cols; col += 1) {
        const id = frame.regionAt(col, row);
        key[row * rect.cols + col] = id < 0 || frame.world.regions[id] === undefined
          ? -1
          : id * 4 + (frame.matches !== undefined && !frame.matches(id) ? 2 : 0) + (frame.ruined?.(id) === true ? 1 : 0);
      }
    }
    const v = this.view;
    const same = v !== null && v.cell === cell && v.world === frame.world && v.cols === rect.cols && v.rows === rect.rows && v.colorblind === this.palette.colorblind && v.key.every((k, i) => k === key[i]);
    if (!same) this.view = this.compose(target, frame, key);
    const view = this.view;
    if (view === null) return;
    target.ctx.drawImage(view.canvas, 0, 0, rect.cols * cell, rect.rows * cell, rect.col * cell, rect.row * cell, rect.cols * cell, rect.rows * cell);
    if (frame.cursor !== null) this.cursorFrame(target, (rect.col + frame.cursor.col) * cell, (rect.row + frame.cursor.row) * cell, cell, frame.cursorLit !== false);
  }

  private compose(target: WorldPictureTarget, frame: WorldPictureFrame, key: Int32Array): WorldMapPicture['view'] {
    const cell = target.cellPx;
    const { rect } = frame;
    const w = rect.cols * cell;
    const h = rect.rows * cell;
    const all = new Raster(w, h);
    const atlas = target.sprites();
    for (let row = 0; row < rect.rows; row += 1) {
      for (let col = 0; col < rect.cols; col += 1) {
        const k = key[row * rect.cols + col] as number;
        if (k < 0) {
          all.rect(col * cell, row * cell, cell, cell, 0);
          continue;
        }
        const id = Math.floor(k / 4);
        const picture = regionPicture(frame.world, id, (k & 1) === 1);
        if (picture === null) continue;
        all.blit(this.regionRaster(atlas, picture, cell, (k & 2) === 2), 0, 0, cell, cell, col * cell, row * cell);
      }
    }
    const canvas = this.view !== null && this.view.canvas.width === w && this.view.canvas.height === h ? this.view.canvas : target.createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (ctx !== null) {
      const image = ctx.createImageData(w, h);
      image.data.set(all.data);
      ctx.putImageData(image, 0, 0);
    }
    return { canvas, key, cell, world: frame.world, cols: rect.cols, rows: rect.rows, colorblind: this.palette.colorblind };
  }

  /**
   * The cursor (24 › Graphical interface › Screens outside the fortress): a thick frame in
   * `world_cursor` round its cell, outside it, rimmed in black on both sides, with a tick at the
   * middle of each side pointing at it, so it shows on any ground; and a light fill of
   * `world_cursor` over the region, which blinks with the designation blink (steady with Reduced
   * motion), the region's picture showing through it.
   */
  cursorFrame(target: Pick<WorldPictureTarget, 'ctx' | 'createCanvas'>, x: number, y: number, cell: number, lit: boolean): void {
    const ctx = target.ctx;
    const p = this.palette;
    const colour = (id: string, fallback: string): Rgb => (p.has(id) ? p.color(id) : p.color(fallback));
    const yellow = colour(WORLD_CURSOR_COLOR, 'yellow');
    const black = p.hex(colour('black', 'black'));
    const t = Math.max(2, Math.floor(cell / 8));
    const e = t + 2;
    if (lit) this.wash(target, x, y, cell, cell, yellow);
    const fill = (fx: number, fy: number, w: number, h: number, c: string): void => {
      if (w <= 0 || h <= 0) return;
      ctx.fillStyle = c;
      ctx.fillRect(fx, fy, w, h);
    };
    const ring = (inset: number, width: number, c: string): void => {
      const x0 = x - e + inset;
      const y0 = y - e + inset;
      const s = cell + 2 * e - 2 * inset;
      if (s <= 0) return;
      fill(x0, y0, s, width, c);
      fill(x0, y0 + s - width, s, width, c);
      fill(x0, y0 + width, width, s - 2 * width, c);
      fill(x0 + s - width, y0 + width, width, s - 2 * width, c);
    };
    // The ticks first, so the frame's rim closes over their roots.
    const mid = Math.floor((cell - t) / 2);
    const len = Math.max(e, Math.floor(cell / 2));
    for (const [tx, ty, w, h] of [
      [x + mid, y - e - len, t, len], [x + mid, y + cell + e, t, len],
      [x - e - len, y + mid, len, t], [x + cell + e, y + mid, len, t],
    ] as const) {
      fill(tx - 1, ty - 1, w + 2, h + 2, black);
      fill(tx, ty, w, h, p.hex(yellow));
    }
    ring(0, 1, black);
    ring(1, t, p.hex(yellow));
    ring(1 + t, 1, black);
  }

  /** The cursor's light fill: `WORLD_CURSOR_FILL` of a colour over a px rectangle, through a 1 × 1 canvas stretched. */
  private wash(target: Pick<WorldPictureTarget, 'ctx' | 'createCanvas'>, x: number, y: number, w: number, h: number, c: Rgb): void {
    let dot = this.fillDot;
    if (dot === null || dot.colour !== c) {
      const canvas = dot?.canvas ?? target.createCanvas(1, 1);
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        const image = ctx.createImageData(1, 1);
        image.data.set([red(c), green(c), blue(c), Math.round(WORLD_CURSOR_FILL * 255)]);
        ctx.putImageData(image, 0, 0);
      }
      dot = { colour: c, canvas };
      this.fillDot = dot;
    }
    target.ctx.drawImage(dot.canvas, 0, 0, 1, 1, x, y, w, h);
  }
}

/**
 * A ground picture recoloured: its most common colour becomes `to`, and every pixel's channels are
 * moved by the same ratio, so its shades, tufts and flecks keep their light and dark.
 */
export function recoloured(src: Raster, to: Rgb): Raster {
  const counts = new Map<Rgb, number>();
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const { c, a } = src.get(x, y);
      if (a > 0) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  let from: Rgb = to;
  let most = 0;
  for (const [c, n] of counts) {
    if (n > most) {
      most = n;
      from = c;
    }
  }
  const channel = (v: number, f: number, t: number): number => (f === 0 ? t : Math.min(255, Math.round((v * t) / f)));
  const out = new Raster(src.width, src.height);
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const { c, a } = src.get(x, y);
      if (a === 0) continue;
      out.set(x, y, (channel(red(c), red(from), red(to)) << 16) | (channel(green(c), green(from), green(to)) << 8) | channel(blue(c), blue(from), blue(to)), a);
    }
  }
  return out;
}
