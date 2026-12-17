/**
 * T-1325: lower ground reads as lower in graphics mode (23 § Graphical mode › The cut). A level below
 * the view's is darkened by `ISO_BELOW_LEVEL_STEPS` for each level down, at most
 * `ISO_BELOW_STEPS_MAX`; and a floor on the view's level whose near (+u or +v) neighbour is open air
 * over lower ground draws the lip, a pale line along that edge.
 */

import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_BELOW_LEVEL_STEPS, ISO_LIP_ALPHA, ISO_LIP_COLOR } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, LineOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

const W = 16;
/** The plateau's edge: a floor on level 2 for x < EDGE, a meadow on level 1 from EDGE on. */
const EDGE = 8;

/** Underground granite: a plateau floor on level 2 west of `EDGE`, a meadow floor on level 1 east of it, open above. */
function site(): World {
  const granite = registry.table('materials').index('granite');
  const map = new Map3D(W, W, 4);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      for (let z = 1; z < 4; z += 1) {
        const ground = x < EDGE ? 2 : 1;
        if (z === ground) map.setKind(map.index(x, y, z), TileKind.Floor, granite);
        else if (z > ground) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      }
    }
  }
  const world = new World({ seed: 't1325', registry, map, startTick: 0 });
  world.init();
  return world;
}

function build(world: World, z: number): DrawList {
  const camera = new IsoCamera(world.readers.map);
  camera.resize(1200, 900);
  camera.centreOn(EDGE, W / 2, z);
  return new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
}

/** The tinted sprites of level `z`, by their frame and place. */
function sprites(list: DrawList, z: number): Map<string, SpriteOp> {
  const out = new Map<string, SpriteOp>();
  for (const level of list.levels) {
    if (level.z !== z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'sprite' && op.tint !== null) out.set(`${String(op.frame.page)}:${op.frame.x},${op.frame.y}@${op.x},${op.y}`, op);
  }
  return out;
}

/** The lines of level `z` drawn at the lip's opacity. */
function lips(list: DrawList, z: number): LineOp[] {
  const out: LineOp[] = [];
  for (const level of list.levels) {
    if (level.z !== z) continue;
    for (const layer of level.layers) for (const op of layer.ops) if (op.kind === 'line' && op.alpha === ISO_LIP_ALPHA) out.push(op);
  }
  return out;
}

describe('T-1325 lower ground reads as lower', () => {
  it('a level below the view is darker by a quarter step a level', () => {
    const world = site();
    const level = sprites(build(world, 1), 1);
    const below = sprites(build(world, 2), 1);
    let compared = 0;
    for (const [key, op] of below) {
      const own = level.get(key);
      if (own === undefined || own.tint === null || op.tint === null) continue;
      const want = palette.dim(own.tint, ISO_BELOW_LEVEL_STEPS);
      // Dimmed once from the material's colour, not twice from the rounded tint: within a unit.
      for (const k of [0, 1, 2] as const) expect(Math.abs(((op.tint >> (8 * k)) & 0xff) - ((want >> (8 * k)) & 0xff))).toBeLessThanOrEqual(1);
      expect(op.tint).not.toBe(own.tint);
      compared += 1;
    }
    expect(compared).toBeGreaterThan(10);
  });

  it("the plateau's edge draws the lip toward the meadow, and nowhere else", () => {
    const world = site();
    const list = build(world, 2);
    const lines = lips(list, 2);
    expect(lines.length).toBeGreaterThan(4);
    // The lip's colour, dimmed by the floor's light alone: no channel above the lip's own.
    for (const op of lines) for (const k of [0, 1, 2] as const) expect((op.color >> (8 * k)) & 0xff).toBeLessThanOrEqual((ISO_LIP_COLOR >> (8 * k)) & 0xff);
    // The meadow's own floors, a level down, have no drop beside them.
    expect(lips(list, 1)).toEqual([]);
  });
});
