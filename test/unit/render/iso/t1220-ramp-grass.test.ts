/**
 * T-1220: the hill-top ghost was crossed by near-black hatched bands, and a hill's rim was striped
 * soil tile by tile, so long ridges read as roads (23 § Graphical mode › The cut, Terrain pictures).
 * A cut top whose column reaches a ramp first (the hill's slope stepping up a level) now ghosts the
 * ramp's ground, grassed as its neighbours, so the ghost is one even area; and an outdoor ramp takes
 * its grassy neighbours' grass, so the rim is a green bank. A ramp with no grass round it stays bare.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_HILL_GHOST_ALPHA } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const loam = registry.table('materials').index('loam');

const W = 24;
/** The view's level: the open ground's. */
const Z = 2;
/** A hill two levels tall (x 14…18, y 14…18), its top on level 4, and a ramp on level 3 at its west edge, over the cut. */
const GHOST_RAMP = [14, 16] as const;
/** A hill one level tall (x 14…18, y 4…8), and a ramp on the view's level west of it, up onto it. */
const RIM_RAMP = [13, 6] as const;

/** Every frame id of a key's animations. */
function framesOf(key: string): Set<number> {
  const out = new Set<number>();
  for (const [anim, n] of Object.entries(SPRITES.get(key)?.frames ?? {})) for (let k = 0; k < n; k += 1) out.add(atlas.frame(atlas.resolve(key), anim, k * 125, 0).id);
  return out;
}
const GRASS = framesOf('tile:floor/grass');
const RAMP_GRASS = framesOf('tile:ramp/grass');

/** Loam under open ground on level 2, grassed or not, with the two hills and their ramps. */
function scene(grass: boolean): { list: DrawList; camera: IsoCamera } {
  const map = new Map3D(W, W, 7);
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = loam;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const top = x >= 14 && x <= 18 && y >= 4 && y <= 8 ? Z + 1 : x >= 14 && x <= 18 && y >= 14 && y <= 18 ? Z + 2 : Z;
      map.setKind(map.index(x, y, top), TileKind.Floor, loam);
      map.setFlag(map.index(x, y, top), TileFlag.Grass, grass);
      for (let z = top + 1; z < map.d; z += 1) map.setKind(map.index(x, y, z), TileKind.Open, 0);
      for (let z = top; z < map.d; z += 1) map.setFlag(map.index(x, y, z), TileFlag.Outdoor, true);
    }
  }
  // The two-level hill's slope: a ramp on level 3 at its west edge, open air over it.
  const g = map.index(GHOST_RAMP[0], GHOST_RAMP[1], Z + 1);
  map.setKind(g, TileKind.Ramp, loam);
  map.setFlag(g, TileFlag.Outdoor, true);
  map.setKind(map.index(GHOST_RAMP[0], GHOST_RAMP[1], Z + 2), TileKind.Open, 0);
  // The rim of the low hill: a ramp on the view's level against its west face.
  map.setKind(map.index(RIM_RAMP[0], RIM_RAMP[1], Z), TileKind.Ramp, loam);
  map.setFlag(map.index(RIM_RAMP[0], RIM_RAMP[1], Z), TileFlag.Grass, false);
  const world = new World({ seed: 't1220', registry, map, startTick: 0 });
  world.init();
  while (world.calendar.hour !== 12) world.calendar.advance(() => undefined);
  world.calendar.isDaylight = true;
  const camera = new IsoCamera(world.readers.map);
  camera.resize(800, 600);
  camera.centreOn(12, 12, Z);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
  return { list, camera };
}

/** The static ops of the view's level anchored at a tile's top centre on plane `plane`. */
function opsAt(b: { list: DrawList; camera: IsoCamera }, [x, y]: readonly [number, number], plane: number): SpriteOp[] {
  const proj = b.camera.projection;
  const { u, v } = proj.viewOf(x, y);
  const p = proj.projectView(u + 0.5, v + 0.5, plane);
  return (b.list.levels.find((l) => l.z === Z)?.layers ?? []).flatMap((l) => l.ops).filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === p.sx && op.y === p.sy);
}

describe('T-1220 ramps under the hill ghost and on a hill\'s rim are grass', () => {
  const green = scene(true);

  it('ghosts a ramp over the cut as grass, at ISO_HILL_GHOST_ALPHA, as the hill\'s top beside it', () => {
    const ghost = opsAt(green, GHOST_RAMP, Z + 1).filter((op) => op.alpha < 1);
    expect(ghost.map((op) => op.alpha)).toEqual([ISO_HILL_GHOST_ALPHA]);
    expect(GRASS.has((ghost[0] as SpriteOp).frame.id)).toBe(true);
    const beside = opsAt(green, [15, 16], Z + 1).filter((op) => op.alpha < 1);
    expect(GRASS.has((beside[0] as SpriteOp).frame.id)).toBe(true);
  });

  it('draws an outdoor ramp beside grass as the grassed ramp, in the grass\'s colour', () => {
    const ramp = opsAt(green, RIM_RAMP, Z).filter((op) => RAMP_GRASS.has(op.frame.id));
    expect(ramp).toHaveLength(1);
    const ground = opsAt(green, [RIM_RAMP[0] - 1, RIM_RAMP[1]], Z).find((op) => GRASS.has(op.frame.id)) as SpriteOp;
    expect(ground).toBeDefined();
    expect((ramp[0] as SpriteOp).tint).toBe(ground.tint);
  });

  it('leaves a ramp with no grass round it bare, and its ghost the bare ground', () => {
    const bare = scene(false);
    expect(opsAt(bare, RIM_RAMP, Z).some((op) => RAMP_GRASS.has(op.frame.id))).toBe(false);
    expect(opsAt(bare, RIM_RAMP, Z).length).toBeGreaterThan(0);
    const ghost = opsAt(bare, GHOST_RAMP, Z + 1).filter((op) => op.alpha < 1);
    expect(ghost).toHaveLength(1);
    expect(GRASS.has((ghost[0] as SpriteOp).frame.id)).toBe(false);
  });
});
