/**
 * T-1026: more items in the graphical map's static layers (23 § Graphical mode › Draw order,
 * Items, Performance). Every chunk's flat pictures are drawn before every chunk's standing ones,
 * so a floor in front never cuts a picture that reaches past its tile; an item that reaches past
 * its tile, stands up or lies beside a wall lies in the static layer; the items of a tile with a
 * tree or a building are drawn after them; and a moving picture is drawn among the standing static
 * pictures in painter's order within its own box, and changes no pixel outside it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import { inDiamond, opBounds, type DrawLevel, type DrawList, type DrawOp, type SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { ITEMS_MARK_KEY } from '@render/sprites/art/items-base';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

class Scene {
  readonly w = new TestWorld({ seed: 't1026-order', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });

  at(x: number, y: number): TileIndex {
    return this.w.index(x, y, Z);
  }

  camera(): IsoCamera {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.zoom = 2;
    camera.centreOn(20, 20, Z);
    return camera;
  }

  build(): DrawList {
    return new IsoRenderer({ registry, palette, atlas }).build({ readers: this.w.readers, view: { reducedMotion: true }, camera: this.camera(), marks: [], animMs: 0 });
  }

  anchor(x: number, y: number): { sx: number; sy: number } {
    const p = this.camera().projection;
    const { u, v } = p.viewOf(x, y);
    return p.projectView(u + 0.5, v + 0.5, Z);
  }
}

function surface(list: DrawList): DrawLevel {
  const l = list.levels.find((x) => x.z === Z);
  if (l === undefined) throw new Error('no surface level');
  return l;
}

/** The sprite ops of a frame of `key` at a tile's anchor. */
function spritesAt(ops: readonly DrawOp[], anchor: { sx: number; sy: number }, key: string, anim = 'idle'): SpriteOp[] {
  const id = atlas.frame(atlas.resolve(key), anim, 0, 0).id;
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && op.frame.id === id && op.x === anchor.sx && op.y === anchor.sy);
}

/** Whether a sprite op has an opaque pixel at world px `(wx, wy)`. */
function paints(op: SpriteOp, wx: number, wy: number): boolean {
  const f = op.frame;
  const i = wx - (op.x - f.anchor.x);
  const j = wy - (op.y - f.anchor.y);
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return false;
  const c = op.clip;
  if (c !== undefined && (wx < c.x0 || wx >= c.x1 || wy < c.y0 || wy >= c.y1)) return false;
  return (atlas.pixels(f).data[(j * f.w + i) * 4 + 3] as number) > 0;
}

describe('T-1026 flat pictures first, standing ones in painter\'s order', () => {
  it('lists every chunk\'s flat layer before every chunk\'s standing layer: the floors in one, the blocks and the items in the other', () => {
    const s = new Scene();
    s.w.carve(s.at(18, 20), TileKind.Wall, registry.table('materials').index('granite'));
    s.w.spawnItem('log', 'oak', s.at(20, 20), 1);
    const level = surface(s.build());
    const flat = level.layers.map((l) => l.key.startsWith('flat:'));
    expect(flat.indexOf(false)).toBeGreaterThan(0);
    expect(flat.slice(flat.indexOf(false)).every((f) => !f)).toBe(true);
    const flats = level.layers.filter((l) => l.key.startsWith('flat:')).flatMap((l) => l.ops);
    const standing = level.layers.filter((l) => !l.key.startsWith('flat:')).flatMap((l) => l.ops);
    // The log and the wall stand; the floor in front of the log lies flat.
    expect(spritesAt(standing, s.anchor(20, 20), 'item:log')).toHaveLength(1);
    expect(spritesAt(flats, s.anchor(20, 20), 'item:log')).toHaveLength(0);
    const front = s.anchor(20, 21);
    expect(flats.some((op) => op.kind === 'sprite' && op.x === front.sx && op.y === front.sy)).toBe(true);
    expect(standing.some((op) => op.kind === 'sprite' && op.x === front.sx && op.y === front.sy)).toBe(false);
    expect(level.moving).toEqual([]);
  });

  it('draws a picture that reaches past its tile whole: no floor drawn after it covers a pixel of it', () => {
    const s = new Scene();
    s.w.spawnItem('shield', 'oak', s.at(20, 20), 1);
    const level = surface(s.build());
    const ops = level.layers.flatMap((l) => l.ops);
    const [shield] = spritesAt(ops, s.anchor(20, 20), 'item:shield');
    if (shield === undefined) throw new Error('no shield');
    const at = ops.indexOf(shield);
    const a = s.anchor(20, 20);
    let outside = 0;
    for (let wy = shield.y - shield.frame.anchor.y; wy < shield.y - shield.frame.anchor.y + shield.frame.h; wy += 1) {
      for (let wx = shield.x - shield.frame.anchor.x; wx < shield.x - shield.frame.anchor.x + shield.frame.w; wx += 1) {
        // Below its diamond's middle, outside it: onto the tiles in front.
        if (!paints(shield, wx, wy) || inDiamond(wx, wy, a.sx, a.sy, 32, 24) || wy + 0.5 <= a.sy) continue;
        outside += 1;
        // Nothing drawn after the shield paints this pixel.
        for (const later of ops.slice(at + 1)) {
          const b = opBounds(later);
          if (wx < b.x0 || wx >= b.x1 || wy < b.y0 || wy >= b.y1) continue;
          if (later.kind === 'sprite') expect(paints(later, wx, wy), `${wx},${wy}`).toBe(false);
          else if (later.kind === 'diamond') expect(inDiamond(wx, wy, later.x, later.y, later.w, later.h)).toBe(false);
        }
      }
    }
    // The shield does reach onto the tiles in front.
    expect(outside).toBeGreaterThan(0);
  });

  it('lies a standing barrel, an item by a wall and an item on a tree\'s tile in the static layer, the last after the tree', () => {
    const s = new Scene();
    const granite = registry.table('materials').index('granite');
    s.w.spawnItem('barrel', 'oak', s.at(20, 20), 1);
    s.w.carve(s.at(23, 21), TileKind.Wall, granite);
    s.w.spawnItem('stone_block', 'granite', s.at(22, 21), 1);
    s.w.carve(s.at(18, 22), TileKind.Tree, registry.table('materials').index('oak'));
    s.w.spawnItem('stone_block', 'granite', s.at(18, 22), 1);
    const level = surface(s.build());
    const standing = level.layers.filter((l) => !l.key.startsWith('flat:')).flatMap((l) => l.ops);
    expect(spritesAt(standing, s.anchor(20, 20), 'item:barrel')).toHaveLength(1);
    expect(spritesAt(standing, s.anchor(22, 21), 'item:stone_block')).toHaveLength(1);
    const [block] = spritesAt(standing, s.anchor(18, 22), 'item:stone_block');
    const tree = standing.findIndex((op) => op.kind === 'sprite' && op !== block && op.x === s.anchor(18, 22).sx && op.y === s.anchor(18, 22).sy);
    expect(block).toBeDefined();
    expect(tree).toBeGreaterThanOrEqual(0);
    expect(standing.indexOf(block as DrawOp)).toBeGreaterThan(tree);
    expect(level.moving).toEqual([]);
  });
});

describe("T-1026 a building over its tile's items", () => {
  it('draws a table after the stone block lying on its tile, and the block still in the static layer', () => {
    const s = new Scene();
    s.w.buildUnchecked('table', s.at(20, 20), 'oak');
    s.w.spawnItem('stone_block', 'granite', s.at(20, 20), 1);
    const level = surface(s.build());
    const standing = level.layers.filter((l) => !l.key.startsWith('flat:')).flatMap((l) => l.ops);
    const a = s.anchor(20, 20);
    const [block] = spritesAt(standing, a, 'item:stone_block');
    if (block === undefined) throw new Error('no block');
    const table = standing.findIndex((op) => op.kind === 'sprite' && op !== block && op.x === a.sx && op.y === a.sy && standing.indexOf(op) > standing.indexOf(block));
    expect(table).toBeGreaterThan(standing.indexOf(block));
    expect(spritesAt(level.moving, a, 'item:stone_block')).toHaveLength(0);
  });

  it("T-1047: marks a table with a block on its tile, after the table, in the block's colour inside the tile; a table with nothing on it has none", () => {
    const markId = atlas.frame(atlas.resolve(ITEMS_MARK_KEY), 'idle', 0, 0).id;
    const marks = (s: Scene): { standing: readonly DrawOp[]; marks: SpriteOp[] } => {
      const level = surface(s.build());
      const standing = level.layers.filter((l) => !l.key.startsWith('flat:')).flatMap((l) => l.ops);
      return { standing, marks: standing.filter((op): op is SpriteOp => op.kind === 'sprite' && op.frame.id === markId) };
    };
    const bare = new Scene();
    bare.w.buildUnchecked('table', bare.at(20, 20), 'oak');
    expect(marks(bare).marks).toEqual([]);
    const s = new Scene();
    s.w.buildUnchecked('table', s.at(20, 20), 'oak');
    s.w.spawnItem('stone_block', 'granite', s.at(20, 20), 1);
    const { standing, marks: found } = marks(s);
    const a = s.anchor(20, 20);
    expect(found).toHaveLength(1);
    const mark = found[0] as SpriteOp;
    const granite = palette.color(registry.table<{ id: string; color: string }>('materials').byId('granite')?.color as string);
    expect([mark.x, mark.y, mark.tint]).toEqual([a.sx, a.sy, granite]);
    // After the table's picture, the last of the tile's.
    const table = standing.findIndex((op) => op.kind === 'sprite' && op.x === a.sx && op.y === a.sy && op !== mark && !spritesAt([op], a, 'item:stone_block').includes(op as SpriteOp));
    expect(table).toBeGreaterThanOrEqual(0);
    expect(standing.indexOf(mark)).toBeGreaterThan(table);
    // Inside the tile's diamond: every pixel it paints.
    const f = mark.frame;
    const px = atlas.pixels(f);
    let painted = 0;
    for (let j = 0; j < f.h; j += 1) {
      for (let i = 0; i < f.w; i += 1) {
        if ((px.data[(j * f.w + i) * 4 + 3] as number) === 0) continue;
        painted += 1;
        const x = mark.x - f.anchor.x + i;
        const y = mark.y - f.anchor.y + j;
        expect(inDiamond(x, y, a.sx, a.sy, ISO_TILE_W, ISO_TILE_H), `${x}, ${y}`).toBe(true);
      }
    }
    expect(painted).toBeGreaterThan(20);
  });
});

describe('T-1026 a moving picture among the standing static pictures', () => {
  /** The RGBA buffer the raster backend draws a list into. */
  function raster(list: DrawList): Uint8ClampedArray | Uint8Array {
    return new RasterBackend(atlas).draw(list).data;
  }

  it('is covered by the wall in front of it, is drawn over the barrel behind it, and changes no pixel outside its own pictures', () => {
    const s = new Scene();
    // A wall in front of the dwarf (+1, 0) and a barrel behind it (−1, −1); both overlap it on the screen.
    s.w.carve(s.at(21, 20), TileKind.Wall, registry.table('materials').index('granite'));
    s.w.spawnItem('barrel', 'oak', s.at(19, 19), 1);
    const without = s.build();
    s.w.spawnDwarf({ at: s.at(20, 20) });
    const withDwarf = s.build();
    const level = surface(withDwarf);
    // The dwarf's own ops, then the wall's drawn again over them, clipped to their box; the barrel is not drawn again.
    const own = level.moving.filter((op) => op.kind === 'sprite' && op.clip === undefined);
    expect(own.length).toBeGreaterThan(0);
    const wall = s.anchor(21, 20);
    const again = level.moving.filter((op): op is SpriteOp => op.kind === 'sprite' && op.clip !== undefined);
    expect(again.length).toBeGreaterThan(0);
    for (const op of again) {
      expect([op.x, op.y]).toEqual([wall.sx, wall.sy]);
      expect(level.moving.indexOf(op)).toBeGreaterThan(level.moving.indexOf(own[own.length - 1] as DrawOp));
    }
    expect(spritesAt(level.moving, s.anchor(19, 19), 'item:barrel')).toHaveLength(0);

    const a = raster(without);
    const b = raster(withDwarf);
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const op of own) {
      const o = opBounds(op);
      box.x0 = Math.min(box.x0, withDwarf.originX + o.x0 * withDwarf.zoom);
      box.y0 = Math.min(box.y0, withDwarf.originY + o.y0 * withDwarf.zoom);
      box.x1 = Math.max(box.x1, withDwarf.originX + o.x1 * withDwarf.zoom);
      box.y1 = Math.max(box.y1, withDwarf.originY + o.y1 * withDwarf.zoom);
    }
    let changed = 0;
    for (let p = 0; p < withDwarf.viewW * withDwarf.viewH; p += 1) {
      if (a[p * 4] === b[p * 4] && a[p * 4 + 1] === b[p * 4 + 1] && a[p * 4 + 2] === b[p * 4 + 2]) continue;
      changed += 1;
      const x = p % withDwarf.viewW;
      const y = Math.floor(p / withDwarf.viewW);
      expect(x >= box.x0 && x < box.x1 && y >= box.y0 && y < box.y1, `${x},${y} outside the dwarf's box`).toBe(true);
      // Where the wall paints, it covers the dwarf.
      const wx = Math.floor((x - withDwarf.originX) / withDwarf.zoom);
      const wy = Math.floor((y - withDwarf.originY) / withDwarf.zoom);
      for (const { clip: _clip, ...whole } of again) expect(paints(whole, wx, wy), `${x},${y} under the wall`).toBe(false);
    }
    expect(changed).toBeGreaterThan(0);
  });
});
