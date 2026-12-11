/**
 * T-937: the marks layer of the graphical map (23 § Graphical mode › Cursor and marks). On a
 * hand-made map each mark kind lists its ops: a box being drawn fills every tile and outlines its
 * edge, a selection only its border tiles, on each tile's drawn surface (a wall's top a level up);
 * a tile list draws the view's level in its cell's colours, a cross where the cell shows `x`, a dot
 * for a fuse zone; a ghost draws the building's picture per tile at 60% tinted by validity, a
 * workshop's pieces as the buildings layer draws them, a red cross on a felled tree; the cursor
 * blinks only without Reduced motion and drops a line over an open tile; the hover outline gives
 * way to the cursor. The glyph mark painter writes no cell in graphics mode.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EntityId } from '@core/types';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { FLUID_ANIM_MS, ISO_LEVEL_PX, ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { glyphChars } from '@render/atlas';
import { computeLayout } from '@render/cellbuffer';
import { fontGlyphMasks } from '@render/font-masks';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DiamondOp, DrawOp, LineOp, SpriteOp } from '@render/iso/draw-list';
import { pieceOf, quarterTurn } from '@render/iso/layers/buildings';
import { BOX_FILL_ALPHA, CURSOR_FILL_ALPHA, cursorShown, drawMarks, GHOST_ALPHA, MARK_FILL_ALPHA } from '@render/iso/layers/marks';
import { ART_MODULES } from '@render/iso/painter';
import { IsoProjection, TURNS, type Turn } from '@render/iso/projection';
import type { LayerContext } from '@render/iso/renderer';
import type { MapMark } from '@render/map-marks';
import { Palette, type Rgb } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { paintMapMarkCells } from '@ui/map-marks-cells';
import { surface } from '../../ui/ui-fixture';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const color = (id: string): Rgb => palette.color(id);

const W = 12;
const H = 12;
/** The view's level: a granite floor over rock, two walls, and a shaft at (9, 9) down to a floor on level 0. */
const Z = 2;

function world(): Map3D {
  const map = new Map3D(W, H, 4);
  const granite = registry.table('materials').index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) map.setKind(map.index(x, y, Z + 1), TileKind.Open, 0);
  map.setKind(map.index(2, 2, Z), TileKind.Wall, granite);
  map.setKind(map.index(3, 2, Z), TileKind.Wall, granite);
  map.setKind(map.index(9, 9, Z), TileKind.Open, 0);
  map.setKind(map.index(9, 9, Z - 1), TileKind.Open, 0);
  map.setKind(map.index(9, 9, 0), TileKind.Floor, granite);
  return map;
}

interface Rig {
  readonly ops: DrawOp[];
  readonly proj: IsoProjection;
  readonly map: Map3D;
  draw(marks: readonly MapMark[]): DrawOp[];
  /** World px of a tile's middle on a plane. */
  at(x: number, y: number, plane: number): { sx: number; sy: number };
}

function rig(turn: Turn = 0, animMs = 0, reducedMotion = true): Rig {
  const map = world();
  const proj = new IsoProjection(W, H, turn);
  const ops: DrawOp[] = [];
  const ctx = {
    scene: null,
    readers: { map: Object.assign(map, { isGlass: () => false }), has: () => false } as unknown as ReaderSet,
    registry,
    palette,
    atlas,
    surface: null,
    projection: proj,
    turn,
    viewZ: Z,
    fromZ: 0,
    animMs,
    reducedMotion,
    materialColor: () => 0xffffff,
    hasArt: (key: string) => atlas.resolve(key).def !== null,
    sprite: () => { throw new Error('the marks push their ops'); },
    push: (op: DrawOp) => ops.push(op),
    flat: () => undefined,
  } as unknown as LayerContext;
  return {
    ops,
    proj,
    map,
    draw(marks) {
      ops.length = 0;
      drawMarks(ctx, marks);
      return ops.slice();
    },
    at(x, y, plane) {
      const { u, v } = proj.viewOf(x, y);
      return proj.projectView(u + 0.5, v + 0.5, plane);
    },
  };
}

const diamonds = (ops: readonly DrawOp[]): DiamondOp[] => ops.filter((o): o is DiamondOp => o.kind === 'diamond');
const lines = (ops: readonly DrawOp[]): LineOp[] => ops.filter((o): o is LineOp => o.kind === 'line');
const sprites = (ops: readonly DrawOp[]): SpriteOp[] => ops.filter((o): o is SpriteOp => o.kind === 'sprite');
const p = (x: number, y: number, z = Z): { x: number; y: number; z: number } => ({ x, y, z });

describe('T-937 the marks layer of the graphical map', () => {
  it('a box being drawn fills every tile in text and outlines its edge, on each tile\'s drawn surface', () => {
    for (const turn of TURNS) {
      const r = rig(turn);
      const ops = r.draw([{ kind: 'box', a: p(4, 3), b: p(1, 1), style: 'drawing' }]);
      const fills = diamonds(ops);
      expect(fills).toHaveLength(4 * 3);
      for (const d of fills) {
        expect(d).toMatchObject({ fill: true, color: color('text'), alpha: BOX_FILL_ALPHA, w: ISO_TILE_W, h: ISO_TILE_H });
      }
      // The walls' tops are a level up; the floors on the view's level.
      const wall = r.at(2, 2, Z + 1);
      const floor = r.at(1, 1, Z);
      expect(fills.some((d) => d.x === wall.sx && d.y === wall.sy)).toBe(true);
      expect(fills.some((d) => d.x === floor.sx && d.y === floor.sy)).toBe(true);
      expect(fills.some((d) => { const q = r.at(2, 2, Z); return d.x === q.sx && d.y === q.sy; })).toBe(false);
      // Every fill comes before the outline: one edge per border tile side, 2 × (4 + 3).
      const edges = lines(ops);
      expect(edges).toHaveLength(14);
      for (const e of edges) expect(e.color).toBe(color('text'));
      expect(ops.findIndex((o) => o.kind === 'line')).toBe(fills.length);
    }
  });

  it('a selection fills only its border tiles and outlines its edge', () => {
    const r = rig();
    const ops = r.draw([{ kind: 'box', a: p(1, 1), b: p(5, 4), style: 'selection' }]);
    expect(diamonds(ops)).toHaveLength(5 * 4 - 3 * 2);
    expect(lines(ops)).toHaveLength(2 * (5 + 4));
    const inner = r.at(3, 3, Z);
    expect(diamonds(ops).some((d) => d.x === inner.sx && d.y === inner.sy)).toBe(false);
  });

  it('a tile list draws the view\'s level in its cell\'s colours, a cross where the cell shows x', () => {
    const r = rig();
    const i = (x: number, y: number, z = Z): number => r.map.index(x, y, z);
    const look: [MapMark, string, number][] = [
      [{ kind: 'tiles', tiles: [i(1, 1), i(1, 2, Z - 1)], style: 'zone_ok' }, 'text_good', 0],
      [{ kind: 'tiles', tiles: [i(1, 1)], style: 'zone_bad' }, 'text_bad', 2],
      [{ kind: 'tiles', tiles: [i(1, 1)], style: 'room' }, 'text_bad', 2],
      [{ kind: 'tiles', tiles: [i(1, 1)], style: 'depot_gap' }, 'alert', 2],
      [{ kind: 'tiles', tiles: [i(1, 1)], style: 'blast' }, 'ghost_bad', 0],
      [{ kind: 'line', tiles: [i(1, 1)], style: 'rune' }, 'ghost_bad', 0],
    ];
    const at = r.at(1, 1, Z);
    for (const [mark, fill, crosses] of look) {
      const ops = r.draw([mark]);
      // The tile on the level below is not drawn.
      expect(diamonds(ops)).toEqual([{ kind: 'diamond', x: at.sx, y: at.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: color(fill), alpha: MARK_FILL_ALPHA, fill: true }]);
      expect(lines(ops)).toHaveLength(crosses);
      for (const l of lines(ops)) expect(l.color).toBe(color('black'));
    }
    const fuse = diamonds(r.draw([{ kind: 'tiles', tiles: [i(1, 1), i(2, 1)], style: 'fuse' }]));
    expect(fuse).toHaveLength(2);
    for (const d of fuse) expect(d).toMatchObject({ color: color('ghost_bad'), alpha: 1, fill: true });
    for (const d of fuse) expect(d.w).toBeLessThan(ISO_TILE_W / 2);
  });

  it('a workshop ghost draws each footprint tile\'s piece at 60%, tinted by its validity', () => {
    const def = atlas.resolve('building:carpenter').def;
    expect(def?.frames['0,0']).toBeDefined();
    for (const turn of TURNS) {
      for (const orientation of [0, 1, 2, 3]) {
        const r = rig(turn);
        const tiles = [];
        for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 3; dx += 1) tiles.push({ tile: r.map.index(5 + dx, 5 + dy, Z), ok: !(dx === 2 && dy === 2), fells: false });
        const ops = r.draw([{ kind: 'ghost', at: p(5, 5), building: 'carpenter', orientation, tiles }]);
        const pics = sprites(ops);
        expect(pics).toHaveLength(9);
        for (let dy = 0; dy < 3; dy += 1) {
          for (let dx = 0; dx < 3; dx += 1) {
            const at = r.at(5 + dx, 5 + dy, Z);
            const pic = pics.find((s) => s.x === at.sx && s.y === at.sy);
            const piece = pieceOf(dx, dy, 3, 3, orientation, turn);
            const want = atlas.frame(atlas.resolve('building:carpenter'), piece.anim, 0, piece.facing);
            expect(pic?.frame).toEqual(want);
            expect(pic?.alpha).toBe(GHOST_ALPHA);
            expect(pic?.tint).toBe(color(dx === 2 && dy === 2 ? 'ghost_bad' : 'ghost_ok'));
          }
        }
      }
    }
  });

  it('a one-tile ghost faces by its orientation and the turn, and a tree it fells has a red cross', () => {
    const r = rig(1);
    const ops = r.draw([{ kind: 'ghost', at: p(6, 6), building: 'bed', orientation: 2, tiles: [{ tile: r.map.index(6, 6, Z), ok: true, fells: true }] }]);
    const [pic] = sprites(ops);
    expect(pic?.frame).toEqual(atlas.frame(atlas.resolve('building:bed'), 'idle', 0, quarterTurn(2, 1)));
    const cross = lines(ops);
    expect(cross).toHaveLength(2);
    for (const l of cross) expect(l.color).toBe(color('red'));
    // The cross is drawn over the picture.
    expect(ops.indexOf(cross[0] as LineOp)).toBeGreaterThan(ops.indexOf(pic as SpriteOp));
  });

  it('the cursor blinks only without Reduced motion', () => {
    expect(cursorShown(0, false)).toBe(true);
    expect(cursorShown(FLUID_ANIM_MS, false)).toBe(false);
    expect(cursorShown(FLUID_ANIM_MS * 2, false)).toBe(true);
    for (let t = 0; t < 4; t += 1) expect(cursorShown(t * FLUID_ANIM_MS, true)).toBe(true);
    const shown = rig(0, 0, false).draw([{ kind: 'cursor', at: p(4, 4) }]);
    const at = rig().at(4, 4, Z);
    expect(diamonds(shown)).toEqual([
      { kind: 'diamond', x: at.sx, y: at.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: color('world_cursor'), alpha: CURSOR_FILL_ALPHA, fill: true },
      { kind: 'diamond', x: at.sx, y: at.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: color('world_cursor'), alpha: 1, fill: false },
    ]);
    expect(rig(0, FLUID_ANIM_MS, false).draw([{ kind: 'cursor', at: p(4, 4) }])).toEqual([]);
    expect(rig(0, FLUID_ANIM_MS, true).draw([{ kind: 'cursor', at: p(4, 4) }])).toHaveLength(2);
  });

  it('while Look shows a creature (a focus mark) the cursor is its outline alone, so the creature is not washed over', () => {
    const at = rig().at(4, 4, Z);
    const focused = rig().draw([{ kind: 'cursor', at: p(4, 4) }, { kind: 'focus', id: 7 as EntityId }]);
    expect(diamonds(focused)).toEqual([
      { kind: 'diamond', x: at.sx, y: at.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: color('world_cursor'), alpha: 1, fill: false },
    ]);
  });

  it('the cursor over an open tile drops a line to the surface seen below; over a wall it sits on the top', () => {
    const r = rig();
    const ops = r.draw([{ kind: 'cursor', at: p(9, 9) }]);
    const [drop] = lines(ops);
    const top = r.at(9, 9, Z);
    const floor = r.at(9, 9, 0);
    expect(drop).toMatchObject({ x0: Math.round(top.sx), y0: Math.round(top.sy), x1: Math.round(floor.sx), y1: Math.round(floor.sy), color: color('world_cursor') });
    expect((drop as LineOp).y1 - (drop as LineOp).y0).toBe(2 * ISO_LEVEL_PX);
    const wall = r.draw([{ kind: 'cursor', at: p(2, 2) }]);
    const wallTop = r.at(2, 2, Z + 1);
    expect(lines(wall)).toEqual([]);
    expect(diamonds(wall)[0]).toMatchObject({ x: wallTop.sx, y: wallTop.sy });
  });

  it('the hover outline is the pointer\'s tile in text, unless the cursor is on it, and goes under the cursor', () => {
    const r = rig(0, FLUID_ANIM_MS, false);
    const at = r.at(3, 5, Z);
    expect(r.draw([{ kind: 'hover', at: p(3, 5) }])).toEqual([{ kind: 'diamond', x: at.sx, y: at.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: color('text'), alpha: 1, fill: false }]);
    // The cursor is on the tile in its blink's hidden phase: nothing is drawn.
    expect(r.draw([{ kind: 'hover', at: p(3, 5) }, { kind: 'cursor', at: p(3, 5) }])).toEqual([]);
    // Over the marks, and under the cursor.
    const s = rig();
    const ops = s.draw([{ kind: 'cursor', at: p(1, 1) }, { kind: 'hover', at: p(3, 5) }, { kind: 'box', a: p(1, 1), b: p(1, 1), style: 'drawing' }]);
    const colours = diamonds(ops).map((d) => d.color);
    expect(colours).toEqual([color('text'), color('text'), color('world_cursor'), color('world_cursor')]);
    expect(diamonds(ops)[1]?.fill).toBe(false);
  });

  it('the glyph mark painter writes no cell in graphics mode', () => {
    const layout = computeLayout(80, 30, false);
    const marks: MapMark[] = [{ kind: 'box', a: p(1, 1), b: p(4, 4), style: 'drawing' }, { kind: 'tiles', tiles: [world().index(2, 2, Z)], style: 'zone_bad' }];
    const glyphs = surface(80, 30);
    paintMapMarkCells({ surface: glyphs, map: layout.map, camX: 0, camY: 0, z: Z, grid: { w: W, h: H } }, marks);
    const graphics = surface(80, 30);
    graphics.mode = 'graphics';
    paintMapMarkCells({ surface: graphics, map: layout.map, camX: 0, camY: 0, z: Z, grid: { w: W, h: H } }, marks);
    expect(graphics.cells.bg).toEqual(surface(80, 30).cells.bg);
    expect(graphics.cells.glyph).toEqual(surface(80, 30).cells.glyph);
    expect(glyphs.cells.bg).not.toEqual(surface(80, 30).cells.bg);
  });

  it('the canvas backend fills a diamond left of world px 0 as it fills one right of it', () => {
    const runs = (x: number): number => {
      let n = 0;
      const ctx = { fillRect: () => { n += 1; }, drawImage: () => undefined, fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: false } as unknown as IsoCtx;
      const backend = new CanvasBackend(atlas, () => null as never, palette);
      backend.op(ctx, { kind: 'diamond', x, y: 40, w: ISO_TILE_W, h: ISO_TILE_H, color: color('text_good'), alpha: 0.5, fill: true }, { ox: 2000, oy: 0, zoom: 2 });
      return n;
    };
    expect(runs(100)).toBeGreaterThan(0);
    expect(runs(-768)).toBe(runs(100));
  });
});
