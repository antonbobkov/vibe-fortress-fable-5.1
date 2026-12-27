/**
 * The far map: the land about the hall close up, with the far places it has heard of, their names and
 * the days to them on the map itself (`ui-screens/menus-and-world.md` § Far places). The hall stands in the middle.
 * The land in reach is bright and bounded by a line; the rest of the world is dim.
 *
 * {@link farMapPlan} lays it out in units of the caller's: whole cells in glyph mode, device pixels in
 * graphics mode, so both draw, and take a click, from one plan. Glyph mode writes cells
 * ({@link composeFarMap}), a region two cells by two; graphics mode paints a picture into the holes
 * the screen left ({@link FarMapPicture}), a region 32 pixels wide at the interface's usual size, over
 * the same region pictures as the world map's.
 */

import type { Registry } from '@core/registry';
import type { CanvasLike, Ctx2D } from '@platform/canvas';
import type { WorldMap } from '@systems/worldgen';
import type { CellBuffer } from './cellbuffer';
import type { Palette, Rgb } from './palette';
import { Raster, shade } from './sprites/raster';
import type { SpriteAtlas } from './sprites/atlas';
import { groundColours, regionPicture, WORLD_CURSOR_COLOR, WorldMapPicture, type PictureLetters, type WorldMapCompositor, type WorldPictureTarget } from './world-map';

/** A place as the far map marks it: every word made, every colour a palette row. */
export interface FarPlace {
  readonly key: string;
  readonly region: number;
  /** `icon:place/<kind>`. */
  readonly sprite: string;
  readonly glyph: string;
  readonly fg: string;
  /** Its name, and under it how far it is. */
  readonly name: string;
  readonly nameFg: string;
  readonly days: string;
  readonly daysFg: string;
}

export interface FarMapFrame {
  readonly world: WorldMap;
  /** The hall's region and what stands beside its mark. */
  readonly hall: number;
  readonly hallName: string;
  /** The land in reach, by region id. */
  readonly reach: ReadonlySet<number>;
  /** The nearest first. */
  readonly places: readonly FarPlace[];
  /** The key of the chosen place, with the road to it drawn; '' for none. */
  readonly chosen: string;
  readonly road: readonly number[];
  /** Where a party of the hall's is on that road or another, if one is away: the region. */
  readonly party?: number;
}

/** The measures of a plan, in its units. */
export interface FarUnits {
  readonly cols: number;
  readonly rows: number;
  /** A region's side. */
  readonly region: number;
  /** A letter's width, a line's height, and the air between a mark and its words. */
  readonly letter: number;
  readonly line: number;
  readonly gap: number;
}

export interface FarBox { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** A mark and its words as they stand. */
export interface FarSpot {
  /** Null for the hall. */
  readonly place: FarPlace | null;
  readonly mark: FarBox;
  readonly lines: readonly { readonly text: string; readonly x: number; readonly y: number; readonly fg: string }[];
  readonly words: FarBox;
}

export interface FarPlan {
  readonly units: FarUnits;
  /** The top left corner of region 0. */
  readonly x0: number;
  readonly y0: number;
  readonly spots: readonly FarSpot[];
}

const meets = (a: FarBox, b: FarBox): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a: FarBox, u: FarUnits): boolean => a.x >= 0 && a.y >= 0 && a.x + a.w <= u.cols && a.y + a.h <= u.rows;

/** Where a region's corner stands. */
export function farCorner(plan: Pick<FarPlan, 'units' | 'x0' | 'y0'>, size: number, region: number): { x: number; y: number } {
  return { x: plan.x0 + (region % size) * plan.units.region, y: plan.y0 + Math.floor(region / size) * plan.units.region };
}

/**
 * Lay the map out with the hall in the middle, or as near it as the world's edges let it stand with no
 * blank beside them. The words of a mark stand to its right, or to its left, under it or over it where
 * they would cover another mark, other words, the road or the edge, and at last off a corner of it (the road before the rest, when no
 * side is free of all); among many places close together they slide up or down beside it, and a name that would still cover
 * something is left out, for the list and the cursor to say; the chosen place's are set first, then the hall's, then the nearest first.
 */
export function farMapPlan(frame: FarMapFrame, units: FarUnits): FarPlan {
  const { size } = frame.world;
  const { region: u, letter, line, gap } = units;
  const middle = (n: number, at: number): number => {
    const free = n - size * u;
    const want = Math.round((n - u) / 2) - at * u;
    return free >= 0 ? Math.floor(free / 2) : Math.max(free, Math.min(0, want));
  };
  const plan = { units, x0: middle(units.cols, frame.hall % size), y0: middle(units.rows, Math.floor(frame.hall / size)) };
  const markOf = (region: number): FarBox => ({ ...farCorner(plan, size, region), w: u, h: u });
  const all: (FarPlace | null)[] = [...frame.places.filter((p) => p.key === frame.chosen), null, ...frame.places.filter((p) => p.key !== frame.chosen)];
  const marks = all.map((p) => markOf(p?.region ?? frame.hall));
  const road = between(frame).map(markOf);
  const taken: FarBox[] = [];
  const spots = all.map((place, k): FarSpot => {
    const mark = marks[k] as FarBox;
    const texts = place === null ? [{ text: frame.hallName, fg: 'text_key' }] : [{ text: place.name, fg: place.nameFg }, { text: place.days, fg: place.daysFg }];
    const w = Math.max(...texts.map((t) => Array.from(t.text).length)) * letter;
    const h = texts.length * line;
    // The cursor's frame stands round the chosen mark, so its words keep a little farther off.
    const off = place !== null && place.key === frame.chosen ? 2 * gap : gap;
    const midY = mark.y + Math.floor((u - h) / 2);
    const midX = mark.x + Math.floor((u - w) / 2);
    const ways: readonly (readonly [number, number, 'left' | 'right' | 'middle'])[] = [
      [mark.x + u + off, midY, 'left'], [mark.x - off - w, midY, 'right'], [midX, mark.y + u + off, 'middle'], [midX, mark.y - off - h, 'middle'],
      // Two places side by side: off a corner of the mark.
      [mark.x + u + off, mark.y + u, 'left'], [mark.x + u + off, mark.y - h, 'left'], [mark.x - off - w, mark.y + u, 'right'], [mark.x - off - w, mark.y - h, 'right'],
    ];
    // Many places close together: up or down beside the mark, a quarter of a region at a time.
    const slid = [1, 2, 3, 4, 5, 6].flatMap((n) => [n, -n]).flatMap((n): (typeof ways)[number][] => {
      const y = midY + Math.round((n * u) / 4);
      return [[mark.x + u + off, y, 'left'], [mark.x - off - w, y, 'right']];
    });
    const free = ([x, y]: readonly [number, number, unknown]): boolean => {
      const box = { x, y, w, h };
      return within(box, units) && !taken.some((b) => meets(b, box)) && !marks.some((m) => m !== mark && meets(m, box));
    };
    const clear = ([x, y]: readonly [number, number, unknown]): boolean => !road.some((r) => meets(r, { x, y, w, h }));
    const [x, y, side] = ways.find((way) => free(way) && clear(way)) ?? ways.find(free) ?? slid.find(free) ?? [mark.x, mark.y, 'left'];
    if (!free([x, y, side]) && place?.key !== frame.chosen) return { place, mark, words: { ...mark, w: 0, h: 0 }, lines: [] };
    const words = { x, y, w, h };
    taken.push(words);
    const lines = texts.map((t, row) => {
      const slack = w - Array.from(t.text).length * letter;
      return { text: t.text, fg: t.fg, x: x + (side === 'left' ? 0 : side === 'right' ? slack : Math.floor(slack / 2)), y: y + row * line };
    });
    return { place, mark, words, lines };
  });
  return { ...plan, spots };
}

/** The place whose mark or words lie under a point, or null. */
export function farPlaceAt(plan: FarPlan, x: number, y: number): FarPlace | null {
  const at = { x, y, w: 1, h: 1 };
  return plan.spots.find((s) => s.place !== null && (meets(s.mark, at) || meets(s.words, at)))?.place ?? null;
}

/** The regions of the road between the hall and the place: neither end. */
const between = (frame: FarMapFrame): readonly number[] => frame.road.slice(1, -1);

// ---------- glyph mode ----------

/** A region's side in cells. */
export const FAR_REGION_CELLS = 2;

/** The units of the glyph map in `cols` × `rows` cells. */
export const farCells = (cols: number, rows: number): FarUnits => ({ cols, rows, region: FAR_REGION_CELLS, letter: 1, line: 1, gap: 1 });

/** Write the map's cells at the buffer's top left. `index` finds a character's glyph. */
export function composeFarMap(cells: CellBuffer, frame: FarMapFrame, plan: FarPlan, compositor: WorldMapCompositor, palette: Palette, index: (ch: string) => number): void {
  const { units, x0, y0 } = plan;
  const { size } = frame.world;
  const black = palette.color('black');
  const cursor = palette.color(WORLD_CURSOR_COLOR);
  const put = (x: number, y: number, glyph: number, fg: Rgb, bg: Rgb = black): void => {
    if (x >= 0 && y >= 0 && x < units.cols && y < units.rows) cells.set(x, y, glyph, fg, bg);
  };
  const four = (region: number, glyph: string, fg: Rgb, bg: Rgb = black): void => {
    const at = farCorner(plan, size, region);
    for (let k = 0; k < FAR_REGION_CELLS ** 2; k += 1) put(at.x + (k % FAR_REGION_CELLS), at.y + Math.floor(k / FAR_REGION_CELLS), index(glyph), fg, bg);
  };
  for (let row = 0; row < units.rows; row += 1) {
    for (let col = 0; col < units.cols; col += 1) {
      const x = Math.floor((col - x0) / FAR_REGION_CELLS);
      const y = Math.floor((row - y0) / FAR_REGION_CELLS);
      if (x < 0 || y < 0 || x >= size || y >= size) {
        put(col, row, 0, black);
        continue;
      }
      const region = y * size + x;
      const cell = compositor.regionCell(frame.world, region);
      // The land in reach a step down, so that the words over it stand out; the rest nearly gone.
      put(col, row, cell.glyph, palette.dim(cell.fg, frame.reach.has(region) ? 1 : 3));
    }
  }
  for (const region of between(frame)) four(region, '∙', cursor);
  if (frame.party !== undefined) four(frame.party, '☺', palette.color('text_good'));
  for (const spot of [...plan.spots].reverse()) {
    const p = spot.place;
    if (p === null) four(frame.hall, '☼', cursor);
    else if (p.key === frame.chosen) four(p.region, p.glyph, black, cursor);
    else four(p.region, p.glyph, palette.color(p.fg));
    for (const line of spot.lines) Array.from(line.text).forEach((ch, k) => put(line.x + k, line.y, index(ch), palette.color(line.fg)));
  }
}

// ---------- graphics mode ----------

/** A region's side in a picture's own px, and the light of the land by where it lies. */
const PICTURE_PX = 16;
const LIGHT_FAR = 0.42;
const LIGHT_SEA = 0.8;
/** The line about the land in reach. */
const EDGE_COLOUR: Rgb = 0xc9963e;

/** The units of the picture in `cols` × `rows` cells of `cellPx`: a region 32 px at a cell of 14 to 16 px. */
export function farPixels(cols: number, rows: number, cellPx: number): FarUnits {
  return { cols: cols * cellPx, rows: rows * cellPx, region: PICTURE_PX * Math.max(1, Math.round(cellPx / 7.5)), letter: cellPx, line: cellPx + 1, gap: Math.max(3, Math.round(cellPx / 3)) };
}

/** Paints the far map and keeps the picture until it shows something else. */
export class FarMapPicture {
  private readonly regions: WorldMapPicture;
  private kept: { canvas: CanvasLike; key: string } | null = null;

  constructor(registry: Registry, private readonly palette: Palette) {
    this.regions = new WorldMapPicture(palette, groundColours(registry));
  }

  paint(target: WorldPictureTarget, frame: FarMapFrame, plan: FarPlan): void {
    const { cols: w, rows: h } = plan.units;
    if (w <= 0 || h <= 0) return;
    const key = [w, h, plan.units.region, plan.units.letter, this.palette.colorblind, frame.world.seed, frame.hall, frame.chosen, frame.road.join(','), frame.party ?? '', frame.reach.size,
      ...frame.places.map((p) => `${p.key}=${p.sprite},${p.name},${p.days},${p.nameFg}`)].join('|');
    if (this.kept?.key !== key) {
      const old = this.kept?.canvas;
      const canvas = old !== undefined && old.width === w && old.height === h ? old : target.createCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (ctx === null) return;
      this.compose(ctx, target, frame, plan);
      this.kept = { canvas, key };
    }
    target.ctx.drawImage(this.kept.canvas, 0, 0, w, h, 0, 0, w, h);
  }

  private compose(ctx: Ctx2D, target: WorldPictureTarget, frame: FarMapFrame, plan: FarPlan): void {
    const { units } = plan;
    const u = units.region;
    const { world } = frame;
    const { size } = world;
    const all = new Raster(units.cols, units.rows);
    all.rect(0, 0, units.cols, units.rows, 0);
    const atlas = target.sprites();
    const sea = (region: number): boolean => world.regions[region]?.biome === 'ocean';
    const beside = (region: number): number[] => {
      const x = region % size;
      return [region - size, x < size - 1 ? region + 1 : -1, region + size, x > 0 ? region - 1 : -1].map((r) => (world.regions[r] === undefined ? -1 : r));
    };
    const pictures = new Map<Raster, Map<number, Raster>>();
    const inLight = (r: Raster, light: number): Raster => {
      if (light === 1) return r;
      let by = pictures.get(r);
      if (by === undefined) pictures.set(r, by = new Map());
      let out = by.get(light);
      if (out === undefined) {
        out = new Raster(r.width, r.height);
        for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) out.set(x, y, shade(r.get(x, y).c, light));
        by.set(light, out);
      }
      return out;
    };
    for (let y = Math.max(0, Math.floor(-plan.y0 / u)); y < size && plan.y0 + y * u < units.rows; y += 1) {
      for (let x = Math.max(0, Math.floor(-plan.x0 / u)); x < size && plan.x0 + x * u < units.cols; x += 1) {
        const id = y * size + x;
        const picture = regionPicture(world, id);
        if (picture === null) continue;
        // The coast's water is bright with its land, so that the land in reach reads as one.
        const light = frame.reach.has(id) ? 1 : sea(id) && beside(id).some((r) => frame.reach.has(r)) ? LIGHT_SEA : LIGHT_FAR;
        all.draw(inLight(this.regions.regionRaster(atlas, picture, u, false), light), plan.x0 + x * u, plan.y0 + y * u);
      }
    }
    // The line about the land in reach, where more land lies beyond it.
    for (const id of frame.reach) {
      const { x, y } = farCorner(plan, size, id);
      beside(id).forEach((next, k) => {
        if (next < 0 || frame.reach.has(next) || sea(next)) return;
        const upright = k % 2 === 1;
        const ex = x + (k === 1 ? u - 1 : -1);
        const ey = y + (k === 2 ? u - 1 : -1);
        if (upright) {
          all.rect(ex - 1, y - 1, 4, u + 2, 0);
          all.rect(ex, y, 2, u, EDGE_COLOUR);
        } else {
          all.rect(x - 1, ey - 1, u + 2, 4, 0);
          all.rect(x, ey, u, 2, EDGE_COLOUR);
        }
      });
    }
    this.road(all, frame, plan);
    const zoom = u / PICTURE_PX;
    const stamp = (sprite: string, at: FarBox): void => {
      all.draw(enlarged(atlas, sprite, zoom), at.x, at.y);
    };
    const chosen = plan.spots.find((s) => s.place !== null && s.place.key === frame.chosen);
    for (const spot of plan.spots) if (spot !== chosen) stamp(spot.place?.sprite ?? 'icon:place/hall', spot.mark);
    if (frame.party !== undefined) stamp('icon:panel/sorties', { ...farCorner(plan, size, frame.party), w: u, h: u });
    const image = ctx.createImageData(units.cols, units.rows);
    image.data.set(all.data);
    ctx.putImageData(image, 0, 0);
    if (chosen !== undefined) {
      // The cursor's frame and wash, then the mark again over the wash.
      this.regions.cursorFrame({ ctx, createCanvas: target.createCanvas }, chosen.mark.x, chosen.mark.y, u, false);
      const mark = target.createCanvas(u, u);
      const on = mark.getContext('2d');
      if (on !== null) {
        const pixels = on.createImageData(u, u);
        pixels.data.set(enlarged(atlas, chosen.place?.sprite ?? '', zoom).data);
        on.putImageData(pixels, 0, 0);
        ctx.drawImage(mark, 0, 0, u, u, chosen.mark.x, chosen.mark.y, u, u);
      }
    }
    const letters = target.letters;
    if (letters === undefined) return;
    // Each spot's words in the interface's letters, rimmed black; the chosen place's last, over any other.
    for (const spot of [...plan.spots].reverse()) for (const line of spot.lines) this.words(ctx, letters, line.text, line.x, line.y, this.palette.color(line.fg));
  }

  /** Two dots a region along the road, yellow in black. */
  private road(all: Raster, frame: FarMapFrame, plan: FarPlan): void {
    const { size } = frame.world;
    const u = plan.units.region;
    const half = Math.max(1, Math.round(u / 16));
    const dots = frame.road.flatMap((id, k) => {
      const a = farCorner(plan, size, id);
      const b = farCorner(plan, size, frame.road[k + 1] ?? id);
      return k + 1 < frame.road.length ? [[a.x, a.y] as const, [(a.x + b.x) / 2, (a.y + b.y) / 2] as const] : [];
    });
    for (const [x, y] of dots.slice(2)) {
      const cx = Math.round(x + u / 2);
      const cy = Math.round(y + u / 2);
      all.rect(cx - 2 * half, cy - 2 * half, 4 * half, 4 * half, 0);
      all.rect(cx - half, cy - half, 2 * half, 2 * half, this.palette.color(WORLD_CURSOR_COLOR));
    }
  }

  private words(ctx: Ctx2D, letters: PictureLetters, text: string, x: number, y: number, fg: Rgb): void {
    const cell = letters.cellPx;
    const go = (colour: Rgb, dx: number, dy: number): void => {
      const sheet = letters.sheet(colour);
      Array.from(text).forEach((ch, k) => {
        if (ch !== ' ') ctx.drawImage(sheet, letters.sourceX(letters.index(ch)), 0, cell, cell, x + k * cell + dx, y + dy, cell, cell);
      });
    };
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if ((dx !== 0 || dy !== 0) && Math.abs(dx) + Math.abs(dy) <= 3) go(0, dx, dy);
    go(fg, 0, 0);
  }
}

/** A sprite's idle frame, each pixel `zoom` wide. */
function enlarged(atlas: SpriteAtlas, sprite: string, zoom: number): Raster {
  return atlas.pixels(atlas.frame(atlas.resolve(sprite), 'idle', 0, 0)).scaled(zoom);
}
