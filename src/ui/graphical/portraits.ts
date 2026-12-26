/**
 * Portraits (24 § Graphical interface › Portraits; `01-architecture/graphical-mode.md` § Module map).
 *
 * A dwarf's portrait is a 32 × 32 bust drawn from its appearance (`appearanceOf`, hashed from its
 * name) in the colours its map sprite's layers wear (`dwarfColors`): the same skin, clothes, hair
 * and beard, so a dwarf looks the same in the Units list, in Look and on the map. A dwarf with a helm
 * on its head wears it, in the helm's material's colour; a child is the smaller bust, beardless.
 * Any other creature is its species' portrait: the head and shoulders of its map picture (the whole
 * of a picture wider than tall), or, for a species with no picture yet, its glyph on the portrait's
 * ground. The map pictures are the sprites the art modules registered: this module imports no art,
 * so glyph mode loads none, and graphics mode, which draws the portraits, has loaded all of it
 * (`app/graphics-slot.ts`).
 *
 * A panel records a `portrait` mark with the look ({@link markPortrait}); the painter draws it
 * ({@link drawPortrait}) in the mark's rectangle, the bust fitted to the rectangle's height: a list
 * row's one-cell portrait is the bust at 16 px, the creature view's larger one at 32 px or more. The
 * design is laid out on a 32-unit grid and drawn at the size asked, each part at least a pixel, so
 * the small portrait is drawn, not shrunk. Each portrait is drawn once per look and size and kept.
 *
 * Presentation only: no random stream, nothing saved; the looks come from the readers.
 */

import { glyphOfCreature } from '@core/species-flags';
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import { appearanceOf, type Appearance, DWARF_BEARD_STYLES, DWARF_HAIR_STYLES, dwarfColors as lookColors, type DwarfColors } from '@render/sprites/appearance';
import { hash01, mix, outline, Raster, shade, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { Lru, tintRaster } from '@render/sprites/tint';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { Surface } from '../surface';
import { growth, type GuiTheme } from './theme';

/** The species drawn as the dwarf body and its layers (the art's `creature:dwarf`): its named creatures get the bust. */
export const PORTRAIT_DWARF_SPECIES = 'dwarf';

/** The design grid a bust is laid out on: a 32 × 32 bust. */
export const PORTRAIT_GRID = 32;

/** A child's bust: the adult's, without a beard, scaled about its bottom centre. */
const CHILD_SCALE = 0.78;

/** From this size up a portrait over more than one cell has an iron rim; a list row's portrait is the bust on its ground. */
const RIM_FROM_PX = 24;

/** The portraits drawn, by look and size: a few hundred dwarves at two sizes fit. */
const PORTRAIT_CACHE = 512;

/** What a portrait shows: a dwarf's looks, or a species. */
export type PortraitLook =
  | {
    readonly kind: 'dwarf';
    readonly appearance: Appearance;
    readonly child: boolean;
    /** The helm's colour (its material's), or null with nothing on its head. */
    readonly helm: Rgb | null;
  }
  | {
    readonly kind: 'species';
    /** The species' content id. */
    readonly species: string;
    /** The species' colour: what its picture is tinted by, and its glyph's colour. */
    readonly color: Rgb;
    /** A hostile's ground is red. */
    readonly hostile: boolean;
  };

interface SpeciesRow {
  readonly id: string;
  readonly fg?: string;
}

/** Whether a dwarf is a child: the dwarves' reader says, else its age. */
function isChild(readers: ReaderSet, id: EntityId, ageTicks: number): boolean {
  if (readers.has('10')) {
    const dwarves = readers.of<{ isChild?(id: EntityId): boolean }>('10');
    if (dwarves.isChild !== undefined) return dwarves.isChild(id);
  }
  return ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR;
}

/** The colour of the helm a creature wears (its material's), or null. */
function helmColor(readers: ReaderSet, registry: Registry, color: (row: string) => Rgb, id: EntityId): Rgb | null {
  const head = readers.entities.get(id, C.Equipment)?.armor.head ?? 0;
  if (head === 0 || !readers.entities.alive(head)) return null;
  const item = readers.entities.get(head, C.Item);
  const material = item === undefined ? undefined : registry.table<{ id: string; color?: string }>('materials').byIndex(item.material);
  return color(material?.color ?? 'iron_gray');
}

/** A creature's portrait look; null for an entity that is not a creature. `color` resolves a palette row. */
export function portraitLook(readers: ReaderSet, registry: Registry, color: (row: string) => Rgb, id: EntityId): PortraitLook | null {
  const c = readers.entities.get(id, C.Creature);
  if (c === undefined) return null;
  const row = registry.table<SpeciesRow>('creatures').byIndex(c.species);
  const species = row?.id ?? '';
  if (species === PORTRAIT_DWARF_SPECIES && c.name !== '') {
    return { kind: 'dwarf', appearance: appearanceOf(c.name, species), child: isChild(readers, id, c.ageTicks), helm: helmColor(readers, registry, color, id) };
  }
  // 10 § The lingering: a lingerer is the dwarf it was.
  if (readers.entities.has(id, C.Lingering)) return { kind: 'dwarf', appearance: appearanceOf(c.name, PORTRAIT_DWARF_SPECIES), child: false, helm: null };
  return { kind: 'species', species, color: color(row?.fg ?? 'text'), hostile: readers.entities.has(id, C.Hostile) };
}

/**
 * Record a creature's portrait in `rect` (graphics mode only; glyph mode records nothing, so its
 * cells and marks are what they were). The cells under it are the panel's: a glyph there is what a
 * species with no picture shows.
 */
export function markPortrait(s: Surface, ctx: { readonly readers: ReaderSet; readonly registry: Registry }, rect: Rect, id: EntityId): void {
  if (s.mode !== 'graphics' || id === 0) return;
  const look = portraitLook(ctx.readers, ctx.registry, (row) => s.color(row), id);
  if (look === null) return;
  s.mark({ kind: 'portrait', rect, creature: id, name: ctx.readers.entities.get(id, C.Creature)?.name ?? '', look });
}

/** What a line's portraits are read with. */
export interface PortraitContext {
  readonly readers: ReaderSet;
  readonly registry: Registry;
}

/** The cell a portrait stands on before a name: its creature's glyph, then a no-break space. */
function portraitCell(ctx: PortraitContext, id: EntityId): string {
  const glyph = glyphOfCreature(ctx.registry, ctx.readers.entities.get(id, C.Creature));
  return `${glyph}\u00a0`;
}

/**
 * A line's text in graphics mode with a portrait's cell (its creature's glyph and a no-break space)
 * before each name of `named` it holds, in order: each creature by its name now, found after the
 * name before it (a creature gone, or renamed, gets none). The words are the line's; the creatures
 * given a cell are returned in the text's order, for {@link markNamePortraits}.
 */
export function namePortraitText(text: string, named: readonly EntityId[] | undefined, ctx: PortraitContext): { text: string; ids: EntityId[] } {
  if (named === undefined || named.length === 0) return { text, ids: [] };
  let out = '';
  let rest = text;
  const ids: EntityId[] = [];
  for (const id of named) {
    const name = ctx.readers.entities.get(id, C.Creature)?.name ?? '';
    const at = name === '' ? -1 : rest.indexOf(name);
    if (at < 0) continue;
    out += `${rest.slice(0, at)}${portraitCell(ctx, id)}${name}`;
    rest = rest.slice(at + name.length);
    ids.push(id);
  }
  return { text: out + rest, ids };
}

/**
 * Mark the portraits of a row of a line drawn from {@link namePortraitText}'s text, at `col`: each
 * portrait cell among its first `width` cells, in order, gets the next creature of `ids`
 * (`next.at`, carried from row to row). Glyph mode marks none.
 */
export function markNamePortraits(s: Surface, ctx: PortraitContext, col: number, row: number, text: string, width: number, ids: readonly EntityId[], next: { at: number }): void {
  if (s.mode !== 'graphics') return;
  const cells = Array.from(text);
  for (let k = 0; k + 1 < cells.length && k < width && next.at < ids.length; k += 1) {
    const id = ids[next.at] as EntityId;
    if (`${cells[k] ?? ''}${cells[k + 1] ?? ''}` !== portraitCell(ctx, id)) continue;
    markPortrait(s, ctx, { col: col + k, row, cols: 1, rows: 1 }, id);
    next.at += 1;
  }
}

/** The sprite key of a species' map picture. */
function speciesKey(species: string): string {
  return `creature:${species}`;
}

/** Whether a portrait draws a picture over its cells (a dwarf, a species with a map picture); else its cells' glyph shows on its ground. */
export function portraitDrawsPicture(look: PortraitLook): boolean {
  return look.kind === 'dwarf' || SPRITES.has(speciesKey(look.species));
}

// ---------- the dwarf's bust ----------

export type { DwarfColors };

/** A dwarf's colours: its map sprite's layers' (`appearance.ts`'s `dwarfColors`), a child's as an adult's. */
export function dwarfColors(a: Appearance, _child: boolean): DwarfColors {
  return lookColors(a);
}

const EYE_WHITE: Rgb = 0xf4f0e8;
const EYE_DARK: Rgb = 0x1a1210;
const BEAD: Rgb = 0xc9963e;
const BUST_OUTLINE: Rgb = 0x0c0a0e;

/** A pen on the 32-unit design grid that draws at `size` px, each part at least a pixel. */
class GridPen {
  private readonly k: number;

  constructor(readonly r: Raster, private readonly size: number, private readonly f: number) {
    this.k = size / PORTRAIT_GRID;
  }

  private px(x: number): number {
    return (PORTRAIT_GRID / 2 + (x - PORTRAIT_GRID / 2) * this.f) * this.k;
  }

  private py(y: number): number {
    return (PORTRAIT_GRID + (y - PORTRAIT_GRID) * this.f) * this.k;
  }

  /** A rectangle of the grid. */
  rect(x: number, y: number, w: number, h: number, c: Rgb): void {
    const x0 = Math.floor(this.px(x));
    const y0 = Math.floor(this.py(y));
    const x1 = Math.max(x0 + 1, Math.floor(this.px(x + w)));
    const y1 = Math.max(y0 + 1, Math.floor(this.py(y + h)));
    this.r.rect(x0, y0, x1 - x0, y1 - y0, c);
  }

  /** An ellipse of the grid: every pixel whose centre falls inside it. */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Rgb): void {
    for (let y = 0; y < this.size; y += 1) {
      const gy = PORTRAIT_GRID + ((y + 0.5) / this.k - PORTRAIT_GRID) / this.f;
      for (let x = 0; x < this.size; x += 1) {
        const gx = PORTRAIT_GRID / 2 + ((x + 0.5) / this.k - PORTRAIT_GRID / 2) / this.f;
        const dx = (gx - cx) / rx;
        const dy = (gy - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.r.set(x, y, c);
      }
    }
  }
}

function drawHair(p: GridPen, style: string, hair: Rgb, skin: Rgb): void {
  const side = shade(hair, 0.8);
  const lit = shade(hair, 1.25);
  const crop = (): void => {
    p.rect(9, 5, 14, 4, hair);
    p.rect(8, 7, 2, 6, hair);
    p.rect(22, 7, 2, 6, side);
    p.rect(11, 5, 5, 1, lit);
  };
  switch (style) {
    case 'bald':
      p.rect(8, 10, 2, 5, hair);
      p.rect(22, 10, 2, 5, side);
      p.rect(12, 8, 5, 1, shade(skin, 1.18));
      break;
    case 'crop':
      crop();
      break;
    case 'long':
      p.rect(9, 4, 14, 5, hair);
      p.rect(7, 6, 3, 17, hair);
      p.rect(22, 6, 3, 17, side);
      p.rect(11, 4, 5, 1, lit);
      break;
    case 'bun':
      p.ellipse(16, 3.5, 3.5, 2.6, hair);
      crop();
      p.rect(14, 5, 4, 1, shade(hair, 0.6));
      break;
    case 'braids':
      crop();
      for (let j = 0; j < 6; j += 1) {
        p.rect(7, 12 + 2 * j, 2, 2, j % 2 === 0 ? hair : shade(hair, 0.72));
        p.rect(23, 12 + 2 * j, 2, 2, j % 2 === 0 ? side : shade(hair, 0.6));
      }
      p.rect(7, 24, 2, 1, BEAD);
      p.rect(23, 24, 2, 1, BEAD);
      break;
    case 'flattop':
      p.rect(9, 2, 14, 7, hair);
      p.rect(9, 2, 14, 1, lit);
      p.rect(8, 7, 2, 6, hair);
      p.rect(22, 7, 2, 6, side);
      break;
  }
}

function drawBeard(p: GridPen, style: string, beard: Rgb, skin: Rgb): void {
  const side = shade(beard, 0.8);
  const moustache = (): void => p.rect(12, 17, 8, 2, shade(beard, 1.12));
  if (style === 'chops') {
    p.rect(8, 13, 3, 9, beard);
    p.rect(21, 13, 3, 9, side);
    p.rect(13, 19, 6, 1, shade(skin, 0.45));
    moustache();
    return;
  }
  p.rect(10, 18, 12, 4, beard);
  p.rect(9, 15, 2, 6, beard);
  p.rect(21, 15, 2, 6, side);
  p.rect(13, 19, 6, 1, shade(skin, 0.45));
  moustache();
  switch (style) {
    case 'short':
      p.rect(12, 22, 8, 1, beard);
      break;
    case 'full':
      p.rect(10, 22, 12, 4, beard);
      p.rect(12, 26, 8, 2, beard);
      p.rect(20, 21, 2, 5, side);
      break;
    case 'long':
      p.rect(10, 22, 12, 6, beard);
      p.rect(11, 28, 10, 2, beard);
      p.rect(13, 30, 6, 2, beard);
      p.rect(20, 21, 2, 7, side);
      break;
    case 'forked':
      p.rect(11, 22, 4, 7, beard);
      p.rect(17, 22, 4, 7, side);
      p.rect(11, 29, 3, 1, beard);
      p.rect(18, 29, 3, 1, side);
      break;
    case 'braided':
      p.rect(11, 22, 10, 2, beard);
      for (let j = 0; j < 4; j += 1) p.rect(14, 24 + 2 * j, 4, 2, j % 2 === 0 ? beard : shade(beard, 0.72));
      p.rect(14, 31, 4, 1, BEAD);
      break;
  }
}

function drawHelm(p: GridPen, helm: Rgb): void {
  p.rect(8, 3, 16, 7, helm);
  p.rect(9, 3, 8, 2, shade(helm, 1.3));
  p.rect(21, 4, 3, 5, shade(helm, 0.8));
  p.rect(7, 8, 18, 2, shade(helm, 0.7));
  p.rect(15, 9, 2, 6, shade(helm, 0.8));
  p.rect(8, 10, 2, 6, shade(helm, 0.7));
  p.rect(22, 10, 2, 6, shade(helm, 0.6));
}

/** A dwarf's bust at `size` px on a clear ground: shoulders, head, hair, beard, helm, outlined. */
export function dwarfBust(look: Extract<PortraitLook, { kind: 'dwarf' }>, size: number): Raster {
  const r = new Raster(size, size);
  const a = look.appearance;
  const { skin, clothes, hair } = dwarfColors(a, look.child);
  const p = new GridPen(r, size, look.child ? CHILD_SCALE : 1);
  // Shoulders in the tunic, lit from the upper left.
  p.ellipse(16, 33, 14, 8, shade(clothes, 0.75));
  p.ellipse(14.5, 32.5, 11, 6.5, clothes);
  p.rect(6, 27, 2, 5, shade(clothes, 1.2));
  // Neck, ears and head.
  p.rect(13, 19, 6, 6, shade(skin, 0.72));
  p.rect(8, 12, 2, 4, shade(skin, 0.9));
  p.rect(22, 12, 2, 4, shade(skin, 0.7));
  p.rect(10, 8, 12, 12, skin);
  p.rect(9, 10, 1, 8, skin);
  p.rect(21, 9, 1, 10, shade(skin, 0.8));
  p.rect(22, 10, 1, 8, shade(skin, 0.78));
  p.rect(11, 8, 3, 5, shade(skin, 1.08));
  // Brows, eyes and nose.
  p.rect(11, 11, 4, 1, shade(hair, 0.7));
  p.rect(17, 11, 4, 1, shade(hair, 0.7));
  p.rect(12, 13, 2, 2, EYE_WHITE);
  p.rect(18, 13, 2, 2, EYE_WHITE);
  p.rect(13, 13, 1, 2, EYE_DARK);
  p.rect(19, 13, 1, 2, EYE_DARK);
  p.rect(15, 13, 3, 5, shade(skin, 0.86));
  p.rect(15, 13, 1, 4, shade(skin, 1.1));
  p.rect(15, 17, 4, 2, shade(skin, 0.72));
  if (look.child) p.rect(13, 19, 6, 1, shade(skin, 0.5));
  drawHair(p, DWARF_HAIR_STYLES[a.hair % DWARF_HAIR_STYLES.length] ?? 'crop', hair, skin);
  if (!look.child) {
    drawBeard(p, DWARF_BEARD_STYLES[a.beard % DWARF_BEARD_STYLES.length] ?? 'short', hair, skin);
    // A few lighter hairs in the beard, placed by the looks: no two beards the same.
    if (size >= PORTRAIT_GRID) {
      for (let i = 0; i < 5; i += 1) {
        const x = 11 + Math.floor(hash01(a.hair, a.beard, a.skin, a.clothing, i) * 10);
        const y = 19 + Math.floor(hash01(a.clothing, a.skin, a.beard, a.hair, i) * 3);
        p.rect(x, y, 1, 1, shade(hair, 1.3));
      }
    }
  }
  if (look.helm !== null) drawHelm(p, look.helm);
  outline(r, BUST_OUTLINE);
  return r;
}

// ---------- a species' portrait ----------

/** A species' map picture, standing and facing the viewer, tinted, cropped to what it covers; null when it has none. */
function speciesPicture(look: Extract<PortraitLook, { kind: 'species' }>): Raster | null {
  const def = SPRITES.get(speciesKey(look.species));
  if (def === undefined) return null;
  const frame = new Raster(def.size.w, def.size.h);
  const anim = def.frames['idle'] !== undefined ? 'idle' : (Object.keys(def.frames).sort()[0] as string);
  def.draw(frame, { facing: 0, anim, frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  const pic = def.tint === 'none' ? frame : tintRaster(frame, look.color);
  // What the creature covers, its soft shadow left out.
  let x0 = pic.width;
  let y0 = pic.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < pic.height; y += 1) {
    for (let x = 0; x < pic.width; x += 1) {
      if (pic.alphaAt(x, y) < 200) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  // Head and shoulders: a square from the top of a tall picture; all of a wide one.
  const h = Math.min(y1 - y0 + 1, Math.max(w, Math.ceil((y1 - y0 + 1) * 0.6)));
  return pic.crop(x0, y0, w, h);
}

/**
 * A picture fitted into a `size` px square (nearest pixel, whole multiples when it grows, or at an
 * interface scale `unit` that is not whole, whole multiples of it too), bottom centred.
 */
function fitted(src: Raster, size: number, unit: number): Raster {
  const out = new Raster(size, size);
  const room = Math.max(1, size - 2);
  const big = Math.max(src.width, src.height);
  const scale = big <= room ? Math.max(1, growth(room / big, unit)) : room / big;
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const ox = Math.floor((size - w) / 2);
  const oy = size - h - (h < room ? Math.floor((room - h) / 2) : 1);
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(src.height - 1, Math.floor(y / scale));
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(src.width - 1, Math.floor(x / scale));
      const { c, a } = src.get(sx, sy);
      if (a > 0) out.set(ox + x, oy + y, c, a);
    }
  }
  return out;
}

// ---------- the portrait ----------

/** The portrait's ground: dark stone warmed by a lantern at the upper left (red for a hostile), in four bands. */
function ground(r: Raster, theme: GuiTheme, hostile: boolean): void {
  const warm = hostile ? mix(theme.stoneDark, theme.danger, 0.3) : mix(theme.stoneDark, theme.lantern, 0.12);
  const cx = r.width * 0.32;
  const cy = r.height * 0.28;
  const far = Math.hypot(r.width, r.height);
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      const t = Math.max(0, 1 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / (far * 0.75));
      r.set(x, y, mix(theme.stoneDark, warm, Math.floor(t * 4) / 4));
    }
  }
}

/** An iron rim, lit at the top and left. */
function rim(r: Raster, theme: GuiTheme): void {
  const w = r.width;
  const h = r.height;
  for (let x = 0; x < w; x += 1) {
    r.set(x, 0, theme.ironLight);
    r.set(x, h - 1, theme.outline);
  }
  for (let y = 0; y < h; y += 1) {
    r.set(0, y, theme.ironLight);
    r.set(w - 1, y, theme.outline);
  }
  for (let x = 1; x < w - 1; x += 1) {
    r.set(x, 1, theme.iron);
    r.set(x, h - 2, theme.iron);
  }
  for (let y = 1; y < h - 1; y += 1) {
    r.set(1, y, theme.iron);
    r.set(w - 2, y, theme.iron);
  }
}

/** How a portrait is drawn beyond its size: whether it has a rim, and the interface's scale (the cell's px over 16). */
export interface PortraitStyle {
  readonly rim: boolean;
  readonly unit: number;
}

/**
 * A portrait `w` × `h` px, opaque: its ground, the bust or the species' picture fitted to its height,
 * and a rim when the style says (by default from {@link RIM_FROM_PX} px).
 */
export function portraitRaster(look: PortraitLook, w: number, h: number, theme: GuiTheme, style: PortraitStyle = { rim: Math.min(w, h) >= RIM_FROM_PX, unit: 1 }): Raster {
  const r = new Raster(w, h);
  ground(r, theme, look.kind === 'species' && look.hostile);
  const framed = style.rim;
  const inset = framed ? 2 : 0;
  const size = Math.max(1, Math.min(w, h) - 2 * inset);
  const x = Math.floor((w - size) / 2);
  const y = h - inset - size;
  if (look.kind === 'dwarf') r.draw(dwarfBust(look, size), x, y);
  else {
    const pic = speciesPicture(look);
    if (pic !== null) r.draw(fitted(pic, size, style.unit), x, y);
  }
  if (framed) rim(r, theme);
  return r;
}

/** The text a look is cached under. */
function lookKey(look: PortraitLook): string {
  if (look.kind === 'species') return `s:${look.species}:${look.color}:${look.hostile ? 1 : 0}`;
  const a = look.appearance;
  return `d:${a.hair},${a.beard},${a.skin},${a.clothing}:${look.child ? 1 : 0}:${look.helm ?? '-'}`;
}

/** The portraits drawn, each a canvas of its own: writing pixels to the screen's own canvas in the middle of a frame makes the browser finish all it had put off. */
const drawn = new WeakMap<CanvasFactory, Lru<string, CanvasLike>>();

/**
 * Draw a portrait into a px rectangle of the canvas: drawn once per look, size, style and theme, then
 * copied. A portrait over more than one cell (`cells`, how many tall) has a rim; a list row's has none.
 */
export function drawPortrait(ctx: Ctx2D, createCanvas: CanvasFactory, theme: GuiTheme, x: number, y: number, w: number, h: number, look: PortraitLook, cells: number, unit: number): void {
  if (w <= 0 || h <= 0) return;
  const style: PortraitStyle = { rim: cells > 1 && Math.min(w, h) >= RIM_FROM_PX, unit };
  const key = `${lookKey(look)}|${w}x${h}|${style.rim ? 1 : 0}:${unit}|${theme.stoneDark},${theme.iron},${theme.lantern},${theme.danger}`;
  let kept = drawn.get(createCanvas);
  if (kept === undefined) drawn.set(createCanvas, (kept = new Lru(PORTRAIT_CACHE)));
  let picture = kept.get(key);
  if (picture === undefined) {
    picture = createCanvas(w, h);
    const on = picture.getContext('2d');
    if (on === null) return;
    const image = on.createImageData(w, h);
    image.data.set(portraitRaster(look, w, h, theme, style).data);
    on.putImageData(image, 0, 0);
    kept.set(key, picture);
  }
  ctx.drawImage(picture, 0, 0, w, h, x, y, w, h);
}
