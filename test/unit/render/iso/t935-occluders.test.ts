/**
 * T-935: the moving pass and the occluder re-draw (23 § Graphical mode › Draw order). A creatures
 * layer stand-in draws a marker on one tile in the moving pass; the renderer lists it after the
 * level's static layers and then draws again the blocks on the three tiles in front of it, in their
 * places in painter's order after it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer, type LayerContext, type LayerPass, type LayerTile } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const MARK = 0xabcdef;

vi.mock('@render/iso/layers/creatures', () => ({
  // Where the stand-in draws: any tile.
  creatureTiles: () => null,
  drawCreatures(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
    if (pass === 'moving' && tile.x === 5 && tile.y === 5) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: 8, h: 6, color: MARK, alpha: 1, fill: true });
  },
}));

describe('T-935 the moving pass', () => {
  it('lists a moving picture after the static layers and the blocks in front of it again over it', () => {
    const registry = loadContent();
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const map = new Map3D(10, 10, 3);
    const granite = registry.table('materials').index('granite');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 2; y <= 5; y += 1) for (let x = 2; x <= 5; x += 1) map.setKind(map.index(x, y, 2), TileKind.Floor, granite);
    const world = new World({ seed: 't935-moving', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    world.init();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(world.readers.map);
    camera.resize(640, 480);
    camera.centreOn(5, 5, 2);
    const list = renderer.build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 });
    const level = list.levels.find((l) => l.z === 2);
    // In front of (5, 5) at turn 0, in painter's order: (5, 6), (6, 5) and (6, 6), rock whose cut top is its one picture.
    const p = camera.projection;
    const anchor = (x: number, y: number): string => {
      const c = p.projectView(x + 0.5, y + 0.5, 2);
      return `${c.sx},${c.sy}`;
    };
    expect(level?.moving.map((op) => (op.kind === 'diamond' && op.color === MARK ? 'marker' : op.kind === 'sprite' ? `${op.x},${op.y}` : op.kind))).toEqual(['marker', anchor(5, 6), anchor(6, 5), anchor(6, 6)]);
  });
});
