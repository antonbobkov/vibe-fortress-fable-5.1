/**
 * T-1025: render-dirty versions per chunk and level (23 § Graphical mode › Performance; 13 §
 * Interfaces › Reader `items.renderChangesSince`). A chunk column keeps a version for every level
 * and one per level; an item laid down or lifted builds again only its own level's layer of the
 * column, and a tile's change still builds every level's.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawLayer, DrawList } from '@render/iso/draw-list';
import { LayerCache } from '@render/iso/layer-cache';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;
const A = { x: 20, y: 20 };
const B = { x: 22, y: 21 };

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
  readonly w = new TestWorld({ seed: 't1025-levels', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(p: { x: number; y: number }, z = Z): TileIndex {
    return this.w.index(p.x, p.y, z);
  }

  build(): DrawList {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(28, 20, Z);
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  }
}

/** The layers of the chunk column holding a tile, by level. */
function columnLayers(list: DrawList, p: { x: number; y: number }): Map<number, DrawLayer> {
  const prefix = `${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.y / CHUNK_SIZE)},`;
  const out = new Map<number, DrawLayer>();
  for (const l of list.levels) {
    const layer = l.layers.find((x) => x.key.startsWith(prefix));
    if (layer !== undefined) out.set(l.z, layer);
  }
  return out;
}

describe('T-1025 render-dirty versions per chunk and level', () => {
  it('a level mark moves that level\'s version alone; a column mark moves every level\'s', () => {
    const cache = new LayerCache(64, 64, 4);
    expect([0, 1, 2, 3].map((z) => cache.levelVersion(1, 1, z))).toEqual([0, 0, 0, 0]);
    cache.markLevel(1, 1, 2);
    expect([0, 1, 2, 3].map((z) => cache.levelVersion(1, 1, z))).toEqual([0, 0, 1, 0]);
    expect(cache.version(1, 1)).toBe(0);
    expect(cache.levelVersion(2, 1, 2)).toBe(0);
    cache.markChunk(1, 1);
    expect([0, 1, 2, 3].map((z) => cache.levelVersion(1, 1, z))).toEqual([1, 1, 2, 1]);
    // Out of the map: nothing.
    cache.markLevel(1, 1, 4);
    cache.markLevel(-1, 0, 0);
    expect([0, 1, 2, 3].map((z) => cache.levelVersion(1, 1, z))).toEqual([1, 1, 2, 1]);
  });

  it('an item laid down or lifted builds its own level\'s layer of the column again and keeps the others', () => {
    const s = new Scene();
    const block = s.w.spawnItem('stone_block', 'granite', s.at(A), 1);
    const before = columnLayers(s.build(), A);
    expect(before.size).toBeGreaterThan(1);
    s.w.items.dropAt(block, s.at(B));
    const after = columnLayers(s.build(), A);
    expect([...after.keys()]).toEqual([...before.keys()]);
    for (const [z, layer] of after) {
      if (z === Z) expect(layer, `level ${z}`).not.toBe(before.get(z));
      else expect(layer, `level ${z}`).toBe(before.get(z));
    }
  });

  it('a tile changed builds the column again on every level drawn', () => {
    const s = new Scene();
    const before = columnLayers(s.build(), A);
    s.w.carve(s.at(A), TileKind.Wall, registry.table('materials').index('granite'));
    s.renderer.onEvents([{ type: 'TilesChanged', tiles: [s.at(A)] }]);
    // Two frames: at most ISO_LAYER_REDRAWS_PER_FRAME layers with an older one to stand in are built in one (T-1035).
    s.build();
    const after = columnLayers(s.build(), A);
    for (const [z, layer] of after) expect(layer, `level ${z}`).not.toBe(before.get(z));
  });
});
