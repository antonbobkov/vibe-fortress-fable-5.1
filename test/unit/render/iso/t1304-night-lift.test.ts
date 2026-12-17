/**
 * T-1304: a fire's lift of the night outdoors falls smoothly, not in tile steps (23 § Graphical mode
 * › The cut, the graphical map's light). An outdoor floor at night with fire light at its corners is
 * drawn at its brightest corner's steps, and a black veil is laid over it shaded from its corners, each
 * corner's share the dimming its own light leaves: so at a corner the floor is dimmed by that corner's
 * steps whichever floor it is drawn on, and two floors side by side meet with no step.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { DIM_FACTOR, ISO_FIRE_LIGHT_NIGHT_LIFT, ISO_FIRE_LIGHT_PARTS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import { type DrawList, type Shade, type SpriteOp } from '@render/iso/draw-list';
import { nightVeil } from '@render/iso/fire-light';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 32;
const Z = 2;
const FIRE = { x: 16, y: 16 };

/** Open granite ground on level 2, outdoor, at night; a fire burning at (16, 16) when `lit`. */
function night(lit: boolean, turn: 0 | 1 | 2 | 3): { list: DrawList; camera: IsoCamera } {
  const granite = registry.table('materials').index('granite');
  const map = new Map3D(W, W, 5);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
      for (let z = Z + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = Z; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  const world = new World({ seed: 't1304', registry, map, startTick: 0 });
  world.init();
  world.calendar.isDaylight = false;
  world.readers.register('06', { state: () => 'clear', daylightHours: () => [6, 19] });
  const burning = new Set<TileIndex>(lit ? [map.index(FIRE.x, FIRE.y, Z)] : []);
  world.readers.register('05', { isBurning: (i: TileIndex) => burning.has(i), burningTiles: () => [...burning], temperatureAt: () => 10 });
  const camera = new IsoCamera(world.readers.map);
  camera.resize(900, 700);
  camera.turn = turn;
  camera.centreOn(FIRE.x, FIRE.y, Z);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
  return { list, camera };
}

describe('T-1304 a fire\'s lift of the night falls smoothly over the ground', () => {
  it('a veil\'s corner leaves the floor dimmed by that corner\'s own steps', () => {
    const sky = 2.5;
    const parts = [ISO_FIRE_LIGHT_PARTS, 5, 1.5, 0];
    const n = nightVeil(sky, parts);
    if (n === null) throw new Error('no veil');
    for (let k = 0; k < 4; k += 1) {
      const own = sky * (1 - ISO_FIRE_LIGHT_NIGHT_LIFT * ((parts[k] as number) / ISO_FIRE_LIGHT_PARTS));
      expect(DIM_FACTOR ** n.steps * (1 - (n.veil?.[k] ?? 0)), `corner ${k}`).toBeCloseTo(DIM_FACTOR ** own, 2);
    }
    // The brightest corner has (all but) no veil; an even light an even one; no night, nothing.
    expect(n.veil?.[0]).toBeLessThan(0.05);
    expect(new Set(nightVeil(sky, [3, 3, 3, 3])?.veil ?? [0]).size).toBe(1);
    expect(nightVeil(0, parts)).toBeNull();
  });

  for (const turn of [0, 1] as const) {
    it(`two lit floors side by side are dimmed alike at their shared corners (turn ${turn})`, () => {
      const lit = night(true, turn);
      const dark = night(false, turn);
      const p = lit.camera.projection;
      /** A floor's tint and its black veil's shade, at night with the fire and without. */
      const ops = (list: DrawList, u: number, v: number): { tint: number; veil: Shade | null } | null => {
        const c = p.projectView(u + 0.5, v + 0.5, Z);
        let tint: number | null = null;
        let veil: Shade | null = null;
        for (const level of list.levels) {
          if (level.z !== Z) continue;
          for (const layer of level.layers) {
            for (const op of layer.ops) {
              if (op.kind === 'sprite' && op.x === c.sx && op.y === c.sy && tint === null) tint = (op as SpriteOp).tint ?? 0xffffff;
              if (op.kind === 'diamond' && op.x === c.sx && op.y === c.sy && op.color === 0x000000 && op.shade !== undefined) veil = op.shade;
            }
          }
        }
        return tint === null ? null : { tint, veil };
      };
      const lum = (c: number): number => ((c >> 16) & 0xff) + ((c >> 8) & 0xff) + (c & 0xff);
      /** How bright the night leaves a floor at each corner (top, right, bottom, left), over the night with no fire. */
      const corners = (u: number, v: number): number[] | null => {
        const a = ops(lit.list, u, v);
        const b = ops(dark.list, u, v);
        if (a === null || b === null) return null;
        const k = lum(a.tint) / lum(b.tint);
        return [0, 1, 2, 3].map((n) => k * (1 - (a.veil?.[n] ?? 0)));
      };
      let worst = 0;
      let pairs = 0;
      const f = p.viewOf(FIRE.x, FIRE.y);
      for (let v = f.v - 6; v <= f.v + 6; v += 1) {
        for (let u = f.u - 6; u < f.u + 6; u += 1) {
          const here = corners(u, v);
          const there = corners(u + 1, v);
          if (here === null || there === null) continue;
          // A's right corner is B's top, A's bottom B's left.
          const pairsOf = [[here[1], there[0]], [here[2], there[3]]] as const;
          if (pairsOf.every(([a, b]) => (a as number) < 1.02 && (b as number) < 1.02)) continue;
          for (const [a, b] of pairsOf) worst = Math.max(worst, Math.abs((a as number) - (b as number)) / Math.min(a as number, b as number));
          pairs += 1;
        }
      }
      expect(pairs).toBeGreaterThan(20);
      expect(worst).toBeLessThan(0.05);
    });
  }
});
