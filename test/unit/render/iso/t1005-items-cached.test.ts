/**
 * T-1005: items in the graphical map's cached static layers (23 § Graphical mode › Items,
 * Performance; 13 § Interfaces › Reader `items.renderChangesSince`). A flat test world drawn by the
 * real renderer: a chunk's layer is built again only when 13 says its loose items changed, a moved,
 * hauled or dropped item redraws its chunk and no other, and the items the static layer would draw
 * otherwise than the moving pictures do are kept with the moving pictures.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { ItemFlag } from '@core/components';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawLayer, DrawList, DrawOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;
/** Two tiles of one chunk, and a tile of the chunk east of it. */
const A = { x: 20, y: 20 };
const B = { x: 22, y: 21 };
const FAR = { x: 36, y: 20 };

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
  readonly w = new TestWorld({ seed: 't1005-items', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(p: { x: number; y: number }): TileIndex {
    return this.w.index(p.x, p.y, Z);
  }

  build(): DrawList {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(28, 20, Z);
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  }

  /** The anchor of a tile's pictures in world px. */
  anchor(p: { x: number; y: number }): { sx: number; sy: number } {
    const camera = new IsoCamera(this.w.readers.map);
    const { u, v } = camera.projection.viewOf(p.x, p.y);
    return camera.projection.projectView(u + 0.5, v + 0.5, Z);
  }
}

function level(list: DrawList): { layers: readonly DrawLayer[]; moving: readonly DrawOp[] } {
  const l = list.levels.find((x) => x.z === Z);
  if (l === undefined) throw new Error('no surface level');
  return l;
}

/** The layer of the chunk column holding a tile, by its key. */
function layerOf(list: DrawList, p: { x: number; y: number }): DrawLayer {
  const prefix = `${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.y / CHUNK_SIZE)},${Z},`;
  const layer = level(list).layers.find((l) => l.key.startsWith(prefix));
  if (layer === undefined) throw new Error(`no layer for ${p.x},${p.y}`);
  return layer;
}

/** Ops showing a still frame of `key` at a tile's anchor. */
function at(ops: readonly DrawOp[], anchor: { sx: number; sy: number }, key: string, anim = 'idle'): number {
  const id = atlas.frame(atlas.resolve(key), anim, 0, 0).id;
  return ops.filter((op) => op.kind === 'sprite' && op.frame.id === id && op.x === anchor.sx && op.y === anchor.sy).length;
}

describe('T-1005 items in the cached static layers', () => {
  it('a cached chunk is not built again when nothing changes, nor when only an item\'s flags change', () => {
    const s = new Scene();
    const block = s.w.spawnItem('stone_block', 'granite', s.at(A), 1);
    const first = s.build();
    const layer = layerOf(first, A);
    expect(at(layer.ops, s.anchor(A), 'item:stone_block')).toBe(1);
    expect(at(level(first).moving, s.anchor(A), 'item:stone_block')).toBe(0);
    const second = s.build();
    expect(layerOf(second, A)).toBe(layer);
    // Forbidden and reserved draw the same: no redraw.
    s.w.items.setFlag(block, ItemFlag.Forbidden, true);
    s.w.items.reserve(block, 7);
    expect(layerOf(s.build(), A)).toBe(layer);
    s.w.step(5);
    expect(layerOf(s.build(), A)).toBe(layer);
  });

  it('a moved item redraws its chunk and no other: drawn on its new tile, gone from the old', () => {
    const s = new Scene();
    const block = s.w.spawnItem('stone_block', 'granite', s.at(A), 1);
    s.w.spawnItem('stone_block', 'granite', s.at(FAR), 1);
    const before = s.build();
    const near = layerOf(before, A);
    const far = layerOf(before, FAR);
    s.w.items.dropAt(block, s.at(B));
    const after = s.build();
    const moved = layerOf(after, A);
    expect(moved).not.toBe(near);
    expect(moved.version).toBeGreaterThan(near.version);
    expect(layerOf(after, FAR)).toBe(far);
    expect(at(moved.ops, s.anchor(A), 'item:stone_block')).toBe(0);
    expect(at(moved.ops, s.anchor(B), 'item:stone_block')).toBe(1);
  });

  it('a hauled item leaves its tile, and a dropped one lies on its new tile, each redrawing the chunk', () => {
    const s = new Scene();
    const block = s.w.spawnItem('stone_block', 'granite', s.at(A), 1);
    const dwarf = s.w.spawnDwarf({ at: s.at(FAR) });
    const before = layerOf(s.build(), A);
    expect(at(before.ops, s.anchor(A), 'item:stone_block')).toBe(1);
    s.w.items.attachToCarrier(block, dwarf);
    const hauled = layerOf(s.build(), A);
    expect(hauled).not.toBe(before);
    expect(at(hauled.ops, s.anchor(A), 'item:stone_block')).toBe(0);
    s.w.items.dropAt(block, s.at(B));
    const dropped = layerOf(s.build(), A);
    expect(dropped).not.toBe(hauled);
    expect(at(dropped.ops, s.anchor(B), 'item:stone_block')).toBe(1);
  });

  it('a container filled, a stack split or consumed, and a new item redraw the chunk', () => {
    const s = new Scene();
    const bag = s.w.spawnItem('bag', 'leather', s.at(A), 1);
    const blocks = s.w.spawnItem('stone_block', 'granite', s.at(B), 5);
    let layer = layerOf(s.build(), A);
    const changes: (() => void)[] = [
      () => s.w.spawnItem('cloth', 'flax_cloth', { containerId: bag }, 1),
      () => s.w.items.split(blocks, 2),
      () => s.w.items.consume(blocks, 1),
      () => s.w.spawnItem('soap', 'tallow', s.at(A), 1),
    ];
    for (const change of changes) {
      change();
      const next = layerOf(s.build(), A);
      expect(next).not.toBe(layer);
      layer = next;
    }
    expect(at(layer.ops, s.anchor(A), 'item:bag', 'full')).toBe(1);
  });

  it('13 counts a generation per change and names the chunks changed since one', () => {
    const s = new Scene();
    const reader = s.w.readers.of<ItemsReader>('13');
    const block = s.w.spawnItem('stone_block', 'granite', s.at(A), 1);
    const g0 = reader.renderChangesSince(-1).generation;
    expect(reader.renderChangesSince(g0)).toEqual({ generation: g0, chunks: [] });
    s.w.items.dropAt(block, s.at(FAR));
    const changed = reader.renderChangesSince(g0);
    expect(changed.generation).toBeGreaterThan(g0);
    // Chunks of one level (T-1025), as Map3D numbers them.
    expect(changed.chunks).toEqual([s.w.map.chunkOf(s.at(A)), s.w.map.chunkOf(s.at(FAR))].sort((a, b) => a - b));
    // A flag changes nothing drawn.
    s.w.items.setFlag(block, ItemFlag.Forbidden, true);
    expect(reader.renderChangesSince(changed.generation).chunks).toEqual([]);
  });

  it('keeps with the moving pictures what the static layer would draw otherwise: a rotten heap, not a standing barrel nor an item by a wall (T-1026)', () => {
    const s = new Scene();
    s.w.spawnItem('barrel', 'oak', s.at(A), 1);
    const wall = { x: B.x + 1, y: B.y };
    s.w.carve(s.at(wall), TileKind.Wall, registry.table('materials').index('granite'));
    s.w.spawnItem('stone_block', 'granite', s.at(B), 1);
    s.w.spawnItem('rotten', 'granite', s.at(FAR), 1);
    const list = s.build();
    const lvl = level(list);
    const statics = lvl.layers.flatMap((l) => l.ops);
    // Since T-1026 the floors are drawn first and the redrawn occluders are clipped: both lie in the static layer.
    expect(at(statics, s.anchor(A), 'item:barrel')).toBe(1);
    expect(at(lvl.moving, s.anchor(A), 'item:barrel')).toBe(0);
    expect(at(statics, s.anchor(B), 'item:stone_block')).toBe(1);
    expect(at(lvl.moving, s.anchor(B), 'item:stone_block')).toBe(0);
    expect(at(statics, s.anchor(FAR), 'item:rotten')).toBe(0);
    expect(at(lvl.moving, s.anchor(FAR), 'item:rotten')).toBe(1);
  });
});

