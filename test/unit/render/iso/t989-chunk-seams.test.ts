/**
 * T-989: wide static pictures across a chunk seam of the graphical map (23 § Graphical mode ›
 * Draw order, Performance). A level's standing pictures are drawn chunk by chunk; two tiles of
 * different chunks drawn against painter's order lie at least `2 × STATIC_REACH_PX` apart on the
 * screen, every terrain, building and plant picture keeps within `STATIC_REACH_PX` of its anchor,
 * and an item picture that reaches further (a big creature's corpse) is drawn with the moving
 * pictures, in painter's order across the seam.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C, type Corpse } from '@core/components';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import { frameReach } from '@render/iso/layers/items';
import { ISO_TILE_W } from '@render/constants';
import { DrawOrder, STATIC_REACH_PX } from '@render/iso/order';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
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

function world(): TestWorld {
  return new TestWorld({ seed: 't989-seams', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
}

function build(w: TestWorld, turn: number, camera = new IsoCamera(w.readers.map)): { list: DrawList; camera: IsoCamera } {
  camera.resize(1280, 960);
  camera.turnBy(toTurn(turn));
  camera.centreOn(CHUNK_SIZE * 2, CHUNK_SIZE * 2, Z);
  return { list: new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 }), camera };
}

describe('T-989 static pictures across a chunk seam', () => {
  it('draws two tiles of different chunks against painter\'s order only when they lie at least twice the static reach apart, at every turn', () => {
    const w = world();
    const order = new DrawOrder(w.readers.map.w, w.readers.map.h);
    for (let turn = 0; turn < 4; turn += 1) {
      const { list, camera } = build(w, turn);
      const p = camera.projection;
      // Each tile's anchor to its key.
      const keyAt = new Map<string, number>();
      for (let y = 0; y < p.h; y += 1) {
        for (let x = 0; x < p.w; x += 1) {
          const { u, v } = p.viewOf(x, y);
          const a = p.projectView(u + 0.5, v + 0.5, Z);
          keyAt.set(`${a.sx},${a.sy}`, order.tile(u, v, Z));
        }
      }
      const level = list.levels.find((l) => l.z === Z);
      // The chunks' flat layers, in the order the standing ones are drawn: one floor per tile.
      const chunks = (level?.layers ?? []).filter((l) => l.key.startsWith('flat:')).map((l) => l.ops.filter((op): op is DrawOp & { kind: 'sprite' } => op.kind === 'sprite').map((op) => ({ x: op.x, y: op.y, key: keyAt.get(`${op.x},${op.y}`) ?? -1 })));
      expect(chunks.length).toBeGreaterThan(8);
      // Pairs drawn against painter's order: the nearest on one row, and the nearest on different rows.
      let inverted = 0;
      let sameRow = Infinity;
      let nearest = Infinity;
      for (let a = 0; a < chunks.length; a += 1) {
        for (let b = a + 1; b < chunks.length; b += 1) {
          for (const t of chunks[a] ?? []) {
            for (const s of chunks[b] ?? []) {
              if (s.key >= t.key) continue;
              inverted += 1;
              if (s.y === t.y) sameRow = Math.min(sameRow, Math.abs(s.x - t.x));
              else nearest = Math.min(nearest, Math.abs(s.x - t.x));
            }
          }
        }
      }
      expect(inverted, `turn ${turn}`).toBeGreaterThan(0);
      // Side by side on one row (neither in front of the other), a tile apart or more.
      expect(sameRow, `turn ${turn}`).toBeGreaterThanOrEqual(ISO_TILE_W);
      expect(nearest, `turn ${turn}`).toBeGreaterThanOrEqual(2 * STATIC_REACH_PX);
    }
  });

  it('keeps every terrain, building and plant picture within the static reach of its anchor', () => {
    for (const def of atlas.sprites.all()) {
      if (!def.key.startsWith('tile:') && !def.key.startsWith('building:') && !def.key.startsWith('plant:')) continue;
      const s = atlas.resolve(def.key);
      for (const [anim, count] of Object.entries(def.frames)) {
        for (let n = 0; n < count; n += 1) {
          for (let facing = 0; facing < 4; facing += 1) {
            const frame = atlas.frame(s, anim, n * 1000, facing);
            expect(frameReach(atlas, frame), `${def.key} ${anim} ${n} ${facing}`).toBeLessThanOrEqual(STATIC_REACH_PX);
          }
        }
      }
    }
  });

  it('draws a corpse wider than the static reach with the moving pictures, and a narrow one in the static layer', () => {
    const w = world();
    const creatures = registry.table('creatures');
    const corpse = (species: string, x: number, y: number): void => {
      const id = w.spawnItem('corpse', 'granite', w.index(x, y, Z), 1);
      const c: Corpse = { species: creatures.index(species), diedTick: 0, wornItems: [], dwarfName: null };
      w.game.world.entities.add(id, C.Corpse, c);
    };
    // The widest corpse on the seam between chunk columns 1 and 2, a wolf beside it.
    const wide = ['magma_wyrm', 'vault_warden', 'mammoth'].find((id) => frameReach(atlas, atlas.frame(atlas.resolve(`creature:${id}`), 'lying', 0, 0)) > STATIC_REACH_PX);
    if (wide === undefined) throw new Error('no corpse reaches past the static reach');
    corpse(wide, 2 * CHUNK_SIZE - 1, 2 * CHUNK_SIZE);
    corpse('wolf', 2 * CHUNK_SIZE - 3, 2 * CHUNK_SIZE);
    const { list, camera } = build(w, 0);
    const level = list.levels.find((l) => l.z === Z);
    const anchorOf = (x: number, y: number): { sx: number; sy: number } => {
      const { u, v } = camera.projection.viewOf(x, y);
      return camera.projection.projectView(u + 0.5, v + 0.5, Z);
    };
    const lying = (species: string): number => atlas.frame(atlas.resolve(`creature:${species}`), 'lying', 0, 0).id;
    const at = (ops: readonly DrawOp[], species: string, a: { sx: number; sy: number }): number => ops.filter((op) => op.kind === 'sprite' && op.frame.id === lying(species) && op.x === a.sx && op.y === a.sy).length;
    const statics = (level?.layers ?? []).flatMap((l) => l.ops);
    const big = anchorOf(2 * CHUNK_SIZE - 1, 2 * CHUNK_SIZE);
    const wolf = anchorOf(2 * CHUNK_SIZE - 3, 2 * CHUNK_SIZE);
    expect(at(statics, wide, big)).toBe(0);
    expect(at(level?.moving ?? [], wide, big)).toBe(1);
    expect(frameReach(atlas, atlas.frame(atlas.resolve('creature:wolf'), 'lying', 0, 0))).toBeLessThanOrEqual(STATIC_REACH_PX);
    expect(at(statics, 'wolf', wolf)).toBe(1);
  });
});
