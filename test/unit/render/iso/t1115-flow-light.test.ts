/**
 * T-1115 (pass 6): the flowing light on an active surface reads the active tiles and their levels as
 * its frame changes (every `ISO_FRAME_MS` of the presentation clock), not every frame, so a river 04
 * moves between levels at every step does not move its light at every step (23 § Fluids, fire and
 * weather). The fluids layer is called as the renderer calls it, `fluidTiles` once a frame and then
 * the moving pass on the tiles it names, with a stand-in scene whose fluids change between frames.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { TileKind } from '@core/map3d';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { CUT_SEEN } from '@render/iso/cut';
import { drawFluids, fluidTiles } from '@render/iso/layers/fluids';
import { lightSwitch } from '@render/iso/look-switch';
import { ART_MODULES } from '@render/iso/painter';
import type { LayerContext, LayerTile, SpriteOptions } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SceneFluid } from '@render/scene/types';
import { fluidHeightPx } from '@render/sprites/art/fluids';
import { SpriteAtlas } from '@render/sprites/atlas';

void ART_MODULES;

let atlas: SpriteAtlas;
let palette: Palette;

beforeAll(() => {
  const registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

const W = 16;
const index = (x: number, y: number, z: number): number => x + y * W + z * W * W;
const A = index(3, 3, 2);
const B = index(4, 3, 2);

/** A stand-in world: each tile's water (level, active), changed between frames. */
interface Water {
  level: number;
  active: boolean;
}

/** The renderer's frame of the fluids layer: `fluidTiles`, then the moving pass on the tiles it names; the lights drawn, by tile. */
/** One map for every frame: a new map (a load) forgets the light's memory. */
const map = { index, kindAt: () => TileKind.Open, flagsAt: () => 0, isOutdoor: () => true };

function frame(scene: object, waters: Map<number, Water>, animMs: number): Map<number, number> {
  Object.assign(scene, {
    fluid: (i: number): SceneFluid | null => {
      const w = waters.get(i);
      return w === undefined ? null : { kind: 'water', level: w.level, active: w.active, frozen: false, mist: false, smoke: false, burning: false };
    },
    movingFluidTiles: () => new Set([...waters].filter(([, w]) => w.active).map(([i]) => i)),
  });
  const lights = new Map<number, number>();
  let at = 0;
  const ctx = {
    readers: { map },
    scene,
    atlas,
    palette,
    animMs,
    reducedMotion: false,
    sprite: (_tile: LayerTile, key: string, _x: number, y: number, o: SpriteOptions = {}) => {
      if (key === 'fluid:water-light' && o.anim === 'flow') lights.set(at, y);
    },
    push: () => undefined,
    flat: () => undefined,
  } as unknown as LayerContext;
  const tiles = fluidTiles(ctx);
  for (const i of [A, B]) {
    if (tiles !== null && !tiles.has(i)) continue;
    at = i;
    drawFluids(ctx, { x: i % W, y: Math.floor(i / W) % W, z: 2, u: 0, v: 0, i, mask: CUT_SEEN, sx: 0, sy: 100, steps: 0 }, 'moving');
  }
  return lights;
}

describe('T-1115 the flowing light by its frame', () => {
  it('keeps the light where the surface was at its frame until the frame changes', () => {
    const scene = {};
    const waters = new Map<number, Water>([[A, { level: 7, active: true }], [B, { level: 6, active: false }]]);
    expect(frame(scene, waters, 0)).toEqual(new Map([[A, 100 - fluidHeightPx(7)]]));
    // 04 steps: A sinks a level and settles, B wakes. Within the light's frame, the light stays as it was.
    waters.set(A, { level: 6, active: false });
    waters.set(B, { level: 7, active: true });
    expect(frame(scene, waters, ISO_FRAME_MS - 1)).toEqual(new Map([[A, 100 - fluidHeightPx(7)]]));
    // The next frame of the light reads them again.
    expect(frame(scene, waters, ISO_FRAME_MS)).toEqual(new Map([[B, 100 - fluidHeightPx(7)]]));
  });

  it('reads them every frame with the measurement\'s switch off, as before', () => {
    const scene = {};
    const waters = new Map<number, Water>([[A, { level: 7, active: true }]]);
    frame(scene, waters, 0);
    waters.set(A, { level: 6, active: true });
    lightSwitch.off = true;
    try {
      expect(frame(scene, waters, 10)).toEqual(new Map([[A, 100 - fluidHeightPx(6)]]));
    } finally {
      lightSwitch.off = false;
    }
  });
});
