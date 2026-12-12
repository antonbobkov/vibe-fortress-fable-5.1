/**
 * T-NEW (level-mouse): with the view a few levels above the ground, the square under the pointer
 * lies under the pointer (23 § Graphical mode › Cursor and marks, Picking). Picking answers a
 * pixel that shows the ground seen down an open column with the column's tile on the view's level;
 * the hover outline (and a box being drawn) is drawn on the surface that column shows, not on the
 * view's floor plane in the air, which lies a level's height higher on the screen for each level
 * between. Checked by the pixels of a view at several levels over flat ground, at every zoom and
 * turn, and on a wall's top and a pit's floor.
 */

import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import { ISO_LEVELS_BELOW, ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { IsoCamera } from '@render/iso/camera';
import { levelsDrawn } from '@render/iso/cut';
import type { DiamondOp, DrawOp } from '@render/iso/draw-list';
import { drawMarks } from '@render/iso/layers/marks';
import { pickTile } from '@render/iso/picking';
import type { LayerContext } from '@render/iso/renderer';
import type { MapMark } from '@render/map-marks';
import { Palette } from '@render/palette';
import { ALL_TURNS, IsoTestMap, topMiddle } from './iso-test-map';

const palette = new Palette(loadContent());

/** The ground: a floor on level 4 over rock, open air above. */
const G = 4;

function camera(map: IsoTestMap, z: number, turn: (typeof ALL_TURNS)[number], zoom: number): IsoCamera {
  const c = new IsoCamera(map);
  c.resize(640, 480);
  c.turn = turn;
  c.zoom = zoom;
  c.centreOn(Math.floor(map.w / 2), Math.floor(map.h / 2), z);
  return c;
}

/** The ops the marks layer draws for `marks`, in the camera's view. */
function marksOf(map: IsoTestMap, cam: IsoCamera, marks: readonly MapMark[]): DrawOp[] {
  const ops: DrawOp[] = [];
  const ctx = {
    readers: { map, has: () => false } as unknown as ReaderSet,
    palette,
    projection: cam.projection,
    turn: cam.turn,
    viewZ: cam.z,
    fromZ: levelsDrawn(cam.z).from,
    animMs: 0,
    reducedMotion: true,
    push: (op: DrawOp) => ops.push(op),
  } as unknown as LayerContext;
  drawMarks(ctx, marks);
  return ops;
}

/** Whether screen px `(px, py)` lies in a diamond op as the camera places it. */
function inDiamond(cam: IsoCamera, d: DiamondOp, px: number, py: number): boolean {
  const c = cam.toScreen(d.x, d.y);
  return Math.abs(px - c.x) / ((d.w * cam.zoom) / 2) + Math.abs(py - c.y) / ((d.h * cam.zoom) / 2) <= 1 + 1e-6;
}

const hoverAt = (map: IsoTestMap, cam: IsoCamera, at: { x: number; y: number; z: number }): DiamondOp => {
  const d = marksOf(map, cam, [{ kind: 'hover', at }]).find((o): o is DiamondOp => o.kind === 'diamond');
  expect(d).toBeDefined();
  return d as DiamondOp;
};

describe('T-NEW (level-mouse) the hover square lies under the pointer on every level', () => {
  it('over flat ground, at every level from the ground to past the levels drawn, at every zoom and turn', () => {
    const map = IsoTestMap.ground(24, 24, G + ISO_LEVELS_BELOW + 4, G);
    for (const z of [G, G + 1, G + 2, G + 4, G + ISO_LEVELS_BELOW, G + ISO_LEVELS_BELOW + 2]) {
      for (const zoom of [1, 2, 3, 4]) {
        for (const turn of ALL_TURNS) {
          const cam = camera(map, z, turn, zoom);
          let checked = 0;
          for (let py = 3.5; py < 480; py += 37) {
            for (let px = 2.5; px < 640; px += 41) {
              // Only the pixels that show the ground, away from the map's side (its faces, and past its far edges nothing).
              const g = cam.groundAt(px, py, G);
              if (g.fx < 1 || g.fy < 1 || g.fx > map.w - 1 || g.fy > map.h - 1) continue;
              const t = pickTile(px, py, cam, map);
              if (t === null) continue;
              expect(t.z).toBe(z);
              expect(inDiamond(cam, hoverAt(map, cam, t), px, py), `level ${z} zoom ${zoom} turn ${turn} at ${px},${py}: ${t.x},${t.y}`).toBe(true);
              checked += 1;
            }
          }
          expect(checked).toBeGreaterThan(10);
        }
      }
    }
  });

  it('on a wall top and down a pit, a box being drawn and the hover lie where picking found them', () => {
    const map = IsoTestMap.ground(24, 24, 16, G);
    map.fill(5, 5, G, 6, 6, G, TileKind.Wall);
    map.fill(13, 13, G - 3, 20, 20, G, TileKind.Open);
    map.fill(13, 13, G - 3, 20, 20, G - 3, TileKind.Floor);
    for (const z of [G, G + 2, G + 5]) {
      for (const turn of ALL_TURNS) {
        const cam = camera(map, z, turn, 2);
        for (const [x, y, plane] of [[5, 6, G + 1], [16, 16, G - 3], [10, 10, G]] as const) {
          const p = topMiddle(cam, x, y, plane);
          const t = pickTile(p.x, p.y, cam, map);
          expect(t, `level ${z} turn ${turn}: ${x},${y}`).toEqual({ x, y, z });
          expect(inDiamond(cam, hoverAt(map, cam, { x, y, z }), p.x, p.y)).toBe(true);
          const box = marksOf(map, cam, [{ kind: 'box', a: { x, y, z }, b: { x, y, z }, style: 'drawing' }]).find((o): o is DiamondOp => o.kind === 'diamond');
          expect(box !== undefined && inDiamond(cam, box, p.x, p.y)).toBe(true);
          expect(box?.w).toBe(ISO_TILE_W);
          expect(box?.h).toBe(ISO_TILE_H);
        }
      }
    }
  });
});
