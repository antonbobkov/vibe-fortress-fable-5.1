/**
 * T-1053: the compositor keeps step 2's surface cells by map column (`render/surface.ts`'s
 * `SurfaceMemo`; 23 § Compositor step 2). A compositor that has drawn the meadow draws it again the
 * same, and a tile whose kind, grass or material changes is drawn afresh: the frame after the change
 * is byte for byte a new compositor's frame.
 */

import { describe, expect, it } from 'vitest';
import { contentRegistry, loadContent } from '@content/loader';
import { regionSpec } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import { Compositor, type ViewState } from '@render/compositor';
import { Palette } from '@render/palette';
import { SurfaceKind, SurfaceMemo } from '@render/surface';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const view = (z: number): ViewState => ({ camX: 20, camY: 20, z, sidebarOpen: false, cursor: null });

/** A frame's cells, copied (a compositor reuses its buffer). */
interface Frame { glyph: number[]; fg: number[]; bg: number[]; cols: number }
function frame(c: Compositor, readers: TestWorld['readers'], z: number): Frame {
  const b = c.compose(readers, view(z), 60, 40);
  return { glyph: Array.from(b.glyph), fg: Array.from(b.fg), bg: Array.from(b.bg), cols: b.cols };
}

function fresh(): Compositor {
  const r = loadContent();
  return new Compositor({ registry: r, palette: new Palette(r) });
}

describe('T-1053 the surface cells kept by column', () => {
  it('a tile whose kind, grass or material changes is composed afresh', () => {
    const s = { ...regionSpec('t1053-meadow', { biome: 'temperate_grassland', peril: 2, traits: [] }, registry), relief: 1 as const };
    const w = new TestWorld({ seed: 't1053-meadow', world: 'local', spec: s, embark: 'none' });
    w.step(1);
    const map = w.map;
    const z = map.columnSurfaceZ(40, 40);
    const kept = fresh();
    const first = frame(kept, w.readers, z);
    expect(frame(kept, w.readers, z)).toEqual(first);
    expect(frame(fresh(), w.readers, z)).toEqual(first);

    // Change tiles of the view's level: grass taken away, a floor's material changed, a floor walled.
    const granite = registry.table('materials').index('granite');
    const changed: [number, number][] = [];
    let n = 0;
    for (let y = 22; y < 50 && changed.length < 30; y += 1) {
      for (let x = 22; x < 70 && changed.length < 30; x += 1) {
        const i = map.index(x, y, z);
        if (map.kindAt(i) !== TileKind.Floor || (map.flagsAt(i) & TileFlag.Outdoor) === 0) continue;
        n += 1;
        if (n % 7 !== 0) continue;
        const k = changed.length % 3;
        if (k === 0) map.setFlag(i, TileFlag.Grass, false);
        else if (k === 1) {
          map.setFlag(i, TileFlag.Grass, false);
          map.setMaterial(i, granite);
        } else map.setKind(i, TileKind.Wall, granite);
        changed.push([x - 20, y - 20]);
      }
    }
    expect(changed.length).toBe(30);
    const after = frame(kept, w.readers, z);
    expect(after).toEqual(frame(fresh(), w.readers, z));
    const at = (f: Frame, col: number, row: number): string => `${f.glyph[row * f.cols + col]}:${f.fg[row * f.cols + col]}`;
    const moved = changed.filter(([col, row]) => at(after, col, row) !== at(first, col, row));
    expect(moved.length).toBeGreaterThan(20);
  });

  it('keeps a cell for its level, kind and colour only; a new biome drops it', () => {
    const memo = new SurfaceMemo();
    memo.setBiome('temperate_grassland');
    const cell = { glyph: 5, fg: 0x336633, bg: 0 };
    memo.put(100, 7, 3, SurfaceKind.Grass, 0x336633, cell);
    expect(memo.get(100, 7, 3, SurfaceKind.Grass, 0x336633)).toEqual(cell);
    expect(memo.get(100, 7, 4, SurfaceKind.Grass, 0x336633)).toBeNull();
    expect(memo.get(100, 7, 3, SurfaceKind.Rock, 0x336633)).toBeNull();
    expect(memo.get(100, 7, 3, SurfaceKind.Grass, 0x336634)).toBeNull();
    expect(memo.get(144, 7, 3, SurfaceKind.Grass, 0x336633)).toBeNull();
    memo.setBiome('temperate_grassland');
    expect(memo.get(100, 7, 3, SurfaceKind.Grass, 0x336633)).toEqual(cell);
    memo.setBiome('desert');
    expect(memo.get(100, 7, 3, SurfaceKind.Grass, 0x336633)).toBeNull();
  });
});
