/**
 * T-1200: a dwarf asleep behind the wagon showed through it as a blue-rimmed pill, a lying body's
 * silhouette with no head or face (23 § Graphical mode › Creatures, › Draw order). A sleeper hidden
 * behind a picture now has no body drawn through it: only its whole `z` is drawn over the picture,
 * in `dwarf_asleep`, where the picture hides it. A fallen creature keeps its silhouette, so a wounded
 * dwarf behind a building can still be found; the sleeper Look shows keeps its own too.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SilhouetteOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SLEEP_Z_KEY, SLEEP_Z_PIXELS } from '@render/sprites/art/sleep';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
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

function framesOf(key: string, anims: readonly string[]): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (const anim of anims) for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

/** A dwarf at (20, 20) with three oaks in front of it at turn 0 (as T-1065's grove), asleep there or out cold. */
function behindTheGrove(how: 'asleep' | 'fallen', focus = false): { list: DrawList; dwarf: EntityId } {
  const w = new TestWorld({ seed: 't1200', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const oak = registry.table('materials').index('oak');
  for (const [x, y] of [[21, 20], [20, 21], [21, 21]] as const) w.carve(w.index(x, y, Z), TileKind.Tree, oak);
  const at = w.index(20, 20, Z);
  const dwarf = w.spawnDwarf({ at, name: 'Knud Ironhand' });
  const e = w.game.world.entities;
  if (how === 'asleep') {
    const brain = e.get(dwarf, C.Brain);
    if (brain === undefined) throw new Error('no brain');
    e.add(dwarf, C.Brain, { ...brain, behavior: 'need', activity: 'sleep', targetTile: at });
  } else {
    const body = e.get(dwarf, C.Body);
    if (body === undefined) throw new Error('no body');
    e.add(dwarf, C.Body, { ...body, conscious: false });
  }
  const camera = new IsoCamera(w.readers.map);
  camera.resize(320, 240);
  camera.turnBy(toTurn(0));
  camera.centreOn(20, 20, Z);
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const marks = focus ? [{ kind: 'focus' as const, id: dwarf }] : [];
  return { list: renderer.build({ readers: w.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks, animMs: 0 }), dwarf };
}

function silhouettes(list: DrawList): SilhouetteOp[] {
  return list.levels.flatMap((l) => l.moving).filter((op): op is SilhouetteOp => op.kind === 'silhouette');
}

const LYING = (): Set<number> => framesOf('dwarf:body/adult', ['asleep', 'lying']);
const Z_FRAME = (): number => atlas.frame(atlas.resolve(SLEEP_Z_KEY), 'idle', 0, 0).id;

describe('T-1200 a sleeper behind a picture shows its z, not its body', () => {
  it('its `z` frame is the lines the creatures layer draws', () => {
    const f = atlas.frame(atlas.resolve(SLEEP_Z_KEY), 'idle', 0, 0);
    const px = atlas.pixels(f);
    const solid: [number, number][] = [];
    for (let y = 0; y < px.height; y += 1) for (let x = 0; x < px.width; x += 1) if ((px.data[(y * px.width + x) * 4 + 3] as number) >= 128) solid.push([x, y]);
    expect(solid.sort()).toEqual(SLEEP_Z_PIXELS.map(([x, y]) => [x, y]).sort());
  });

  it('a dwarf asleep behind the grove: every silhouette is its `z` in dwarf_asleep, none its body, and the `z` is drawn whole', () => {
    const { list } = behindTheGrove('asleep');
    const ops = silhouettes(list);
    expect(ops.length).toBeGreaterThan(0);
    const z = Z_FRAME();
    const asleep = palette.color('dwarf_asleep');
    for (const op of ops) {
      expect(op.frames.map((f) => f.id)).toEqual([z]);
      expect(op.color).toBe(asleep);
    }
    // The `z` lies over the sleeper's anchor, as the creatures layer draws it; each of its pixels is dwarf_asleep in the picture drawn.
    const body = list.levels.flatMap((l) => l.moving).find((op): op is SpriteOp => op.kind === 'sprite' && LYING().has(op.frame.id));
    expect(body).toBeDefined();
    const { x, y } = body as SpriteOp;
    // T-1221: the 5 px `z`'s bottom row 10 px over the anchor, as the 3 px one's was.
    expect(ops.every((op) => op.x === x + 4 && op.y === y - 14)).toBe(true);
    const out = new RasterBackend(atlas).draw(list);
    for (const [dx, dy] of SLEEP_Z_PIXELS) {
      const sx = Math.round((x + 4 + dx) * list.zoom + list.originX);
      const sy = Math.round((y - 14 + dy) * list.zoom + list.originY);
      expect(out.get(sx, sy).c, `z pixel ${dx},${dy}`).toBe(asleep);
    }
  });

  it('a dwarf out cold behind the grove keeps its body silhouette, so a wounded dwarf is still found', () => {
    const ops = silhouettes(behindTheGrove('fallen').list);
    expect(ops.length).toBeGreaterThan(0);
    const lying = LYING();
    for (const op of ops) expect(op.frames.some((f) => lying.has(f.id))).toBe(true);
  });

  it('the sleeper Look shows keeps its body silhouette, and its `z` too', () => {
    const ops = silhouettes(behindTheGrove('asleep', true).list);
    const lying = LYING();
    expect(ops.some((op) => op.frames.some((f) => lying.has(f.id)))).toBe(true);
    expect(ops.some((op) => op.frames.length === 1 && op.frames[0]?.id === Z_FRAME())).toBe(true);
  });
});
