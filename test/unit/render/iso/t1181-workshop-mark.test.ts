/**
 * T-1181: a building standing on goods wears one items mark (`mark:items`), on its footprint's front
 * tile (the nearest the viewer at the camera's turn), not one on every tile that goods lie on
 * (23 § Graphical mode › Items). A piece of furniture (one tile) keeps its mark. The mark of a
 * building that reaches over a chunk's edge follows items laid on its tiles in the other chunk.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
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

function materialColor(id: string): number {
  return palette.color(registry.table<{ id: string; color: string }>('materials').byId(id)?.color as string);
}

class Shop {
  readonly w = new TestWorld({ seed: 't1181-mark', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });
  /** The workshop's tiles, as the map has them. */
  tiles: { x: number; y: number }[] = [];

  constructor(
    readonly cx: number,
    readonly cy: number,
  ) {}

  workshop(): this {
    const id = this.w.build('carpenter', this.w.index(this.cx, this.cy, Z), 'oak');
    const map = this.w.readers.map;
    for (let y = this.cy - 4; y <= this.cy + 4; y += 1) for (let x = this.cx - 4; x <= this.cx + 4; x += 1) if (map.buildingAt(map.index(x, y, Z)) === id) this.tiles.push({ x, y });
    expect(this.tiles).toHaveLength(9);
    return this;
  }

  item(type: string, material: string, x: number, y: number): void {
    this.w.spawnItem(type, material, this.w.index(x, y, Z), 1);
  }

  camera(turn: number): IsoCamera {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(turn));
    camera.centreOn(this.cx, this.cy, Z);
    return camera;
  }

  list(turn = 0): DrawList {
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera: this.camera(turn), marks: [], animMs: 0 });
  }

  /** The workshop's tile the viewer sees nearest at a turn: the largest u + v. */
  front(turn: number): { x: number; y: number } {
    const p = this.camera(turn).projection;
    let best = this.tiles[0] as { x: number; y: number };
    for (const t of this.tiles) {
      const a = p.viewOf(t.x, t.y);
      const b = p.viewOf(best.x, best.y);
      if (a.u + a.v > b.u + b.v) best = t;
    }
    return best;
  }

  anchor(turn: number, t: { x: number; y: number }): { sx: number; sy: number } {
    const p = this.camera(turn).projection;
    const { u, v } = p.viewOf(t.x, t.y);
    return p.projectView(u + 0.5, v + 0.5, Z);
  }
}

/** The items marks drawn in the level's static layers (the moving pass may draw one again over a moving picture behind it). */
function marks(list: DrawList): SpriteOp[] {
  const id = atlas.frame(atlas.resolve(ITEMS_MARK_KEY), 'idle', 0, 0).id;
  const level = list.levels.find((l) => l.z === Z);
  const ops: DrawOp[] = level?.layers.flatMap((l) => l.ops) ?? [];
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && op.frame.id === id);
}

describe('T-1181 one items mark per building, on its front tile', () => {
  it('a 3 × 3 workshop with goods on all nine tiles draws one mark, on its front tile, at every turn', () => {
    const s = new Shop(20, 20).workshop();
    for (const t of s.tiles) s.item('stone_block', 'granite', t.x, t.y);
    for (let turn = 0; turn < 4; turn += 1) {
      const found = marks(s.list(turn));
      expect(found, `turn ${turn}`).toHaveLength(1);
      const a = s.anchor(turn, s.front(turn));
      const m = found[0] as SpriteOp;
      expect([m.x, m.y, m.tint], `turn ${turn}`).toEqual([a.sx, a.sy, materialColor('granite')]);
    }
  });

  it("goods on its back tile alone: the mark still lies on the front tile, in those goods' colour", () => {
    const s = new Shop(20, 20).workshop();
    const front = s.front(0);
    const back = s.tiles.find((t) => t.x === front.x - 2 && t.y === front.y - 2) as { x: number; y: number };
    s.item('log', 'oak', back.x, back.y);
    const found = marks(s.list());
    expect(found).toHaveLength(1);
    const a = s.anchor(0, front);
    expect([found[0]?.x, found[0]?.y, found[0]?.tint]).toEqual([a.sx, a.sy, materialColor('oak')]);
  });

  it('the colour is the first top item found from the front', () => {
    const s = new Shop(20, 20).workshop();
    const front = s.front(0);
    s.item('log', 'oak', front.x - 2, front.y - 2);
    s.item('stone_block', 'granite', front.x - 1, front.y);
    expect(marks(s.list())[0]?.tint).toBe(materialColor('granite'));
  });

  it('a workshop with nothing on it has no mark', () => {
    const s = new Shop(20, 20).workshop();
    expect(marks(s.list())).toEqual([]);
  });

  it('a chair on a tile with an item still draws its mark there', () => {
    const s = new Shop(20, 20);
    s.w.build('chair', s.w.index(20, 20, Z), 'oak');
    s.item('stone_block', 'granite', 20, 20);
    const found = marks(s.list());
    expect(found).toHaveLength(1);
    const a = s.anchor(0, { x: 20, y: 20 });
    expect([found[0]?.x, found[0]?.y, found[0]?.tint]).toEqual([a.sx, a.sy, materialColor('granite')]);
  });

  it("goods laid on a workshop's tile in another chunk than its front tile mark the front tile at the next frame", () => {
    // The workshop's middle column on the chunk edge's west side: its front tile (turn 0) lies in the next chunk.
    const s = new Shop(CHUNK_SIZE - 1, 20).workshop();
    const front = s.front(0);
    const far = s.tiles.find((t) => Math.floor(t.x / CHUNK_SIZE) !== Math.floor(front.x / CHUNK_SIZE)) as { x: number; y: number };
    expect(far).toBeDefined();
    expect(marks(s.list())).toEqual([]);
    s.item('log', 'oak', far.x, far.y);
    s.w.step(1);
    const found = marks(s.list());
    expect(found).toHaveLength(1);
    const a = s.anchor(0, front);
    expect([found[0]?.x, found[0]?.y, found[0]?.tint]).toEqual([a.sx, a.sy, materialColor('oak')]);
    // The renderer's own layers, kept: the same as a fresh renderer draws.
    const fresh = new IsoRenderer({ registry, palette, atlas });
    const again = fresh.build({ readers: s.w.readers, view: { reducedMotion: true }, camera: s.camera(0), marks: [], animMs: 0 });
    expect(marks(again).map((m) => [m.x, m.y, m.tint])).toEqual(found.map((m) => [m.x, m.y, m.tint]));
  });
});
