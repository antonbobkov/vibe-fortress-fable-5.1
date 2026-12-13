/**
 * T-1179: a tile of two or more things draws the next thing behind its top one, at the heap's
 * offset (23 § Graphical mode › Items): felled logs lie two to a tile as two logs, not as a log
 * with the generic heap in `gray` behind it.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { HEAP_OFFSET } from '@render/iso/layers/items';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { GENERIC_HEAP_KEY } from '@render/sprites/art/items-base';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const Z = FLAT_TEST_SURFACE_Z;
const X = 20;
const Y = 20;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

function framesOf(key: string, anim = 'idle'): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  const count = s.def?.frames[anim] ?? 1;
  for (let f = 0; f < count; f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

function materialColor(id: string): number {
  return palette.color(registry.table<{ id: string; color: string }>('materials').byId(id)?.color as string);
}

class Pile {
  readonly w = new TestWorld({ seed: 't1179-heap', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(dx: number): TileIndex {
    return this.w.index(X + dx, Y, Z);
  }

  item(type: string, material: string, dx: number, count = 1): EntityId {
    return this.w.spawnItem(type, material, this.at(dx), count);
  }

  ops(): readonly DrawOp[] {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(0));
    camera.centreOn(X + 3, Y, Z);
    const list: DrawList = this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
    const level = list.levels.find((l) => l.z === Z);
    return [...(level?.layers.flatMap((l) => l.ops) ?? []), ...(level?.moving ?? [])];
  }

  anchor(dx: number): { sx: number; sy: number } {
    const camera = new IsoCamera(this.w.readers.map);
    const { u, v } = camera.projection.viewOf(X + dx, Y);
    return camera.projection.projectView(u + 0.5, v + 0.5, Z);
  }
}

/** The sprites at a tile's anchor plus an offset showing a frame of `key`'s `anim`. */
function at(ops: readonly DrawOp[], a: { sx: number; sy: number }, key: string, offset: readonly [number, number] = [0, 0], anim = 'idle'): SpriteOp[] {
  const ids = framesOf(key, anim);
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id) && op.x === a.sx + offset[0] && op.y === a.sy + offset[1]);
}

/** Every picture at the heap's offset from a tile's anchor (only a thing behind the top one is drawn there). */
function behindAt(ops: readonly DrawOp[], a: { sx: number; sy: number }): SpriteOp[] {
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && op.x === a.sx + HEAP_OFFSET[0] && op.y === a.sy + HEAP_OFFSET[1]);
}

describe('T-1179 a pile draws its next thing behind the top one, not a grey heap', () => {
  it('three logs: two log pictures, the second at the heap offset and drawn first; no generic heap', () => {
    const s = new Pile();
    for (let n = 0; n < 3; n += 1) s.item('log', 'oak', 0);
    const ops = s.ops();
    const a = s.anchor(0);
    const top = at(ops, a, 'item:log');
    const behind = at(ops, a, 'item:log', HEAP_OFFSET);
    expect(top).toHaveLength(1);
    expect(behind).toHaveLength(1);
    expect(behind[0]?.tint).toBe(materialColor('oak'));
    expect(ops.indexOf(behind[0] as SpriteOp)).toBeLessThan(ops.indexOf(top[0] as SpriteOp));
    expect(at(ops, a, GENERIC_HEAP_KEY, HEAP_OFFSET)).toHaveLength(0);
    expect(behindAt(ops, a)).toHaveLength(1);
  });

  it('one log, or one stack, draws one picture, as before', () => {
    const s = new Pile();
    s.item('log', 'oak', 0);
    s.item('stone_block', 'granite', 2, 5);
    const ops = s.ops();
    expect(behindAt(ops, s.anchor(0))).toHaveLength(0);
    expect(at(ops, s.anchor(0), 'item:log')).toHaveLength(1);
    expect(behindAt(ops, s.anchor(2))).toHaveLength(0);
    expect(at(ops, s.anchor(2), 'pile:stone_block')).toHaveLength(1);
  });

  it('a mixed tile draws its second thing behind (the next by step 5\'s order), each in its own colour', () => {
    const s = new Pile();
    // The sword is worth more than the log: it is the top one; the log lies behind it.
    s.item('log', 'birch', 0);
    s.item('short_sword', 'iron', 0);
    const ops = s.ops();
    const a = s.anchor(0);
    expect(at(ops, a, 'item:short_sword')).toHaveLength(1);
    expect(at(ops, a, 'item:short_sword', HEAP_OFFSET)).toHaveLength(0);
    const log = at(ops, a, 'item:log', HEAP_OFFSET);
    expect(log).toHaveLength(1);
    expect(log[0]?.tint).toBe(materialColor('birch'));
    expect(at(ops, a, GENERIC_HEAP_KEY, HEAP_OFFSET)).toHaveLength(0);
  });

  it('logs of two woods: the one behind is drawn in its own wood', () => {
    const s = new Pile();
    const oak = s.item('log', 'oak', 0);
    const birch = s.item('log', 'birch', 0);
    const ops = s.ops();
    const a = s.anchor(0);
    const top = at(ops, a, 'item:log')[0];
    const behind = at(ops, a, 'item:log', HEAP_OFFSET)[0];
    expect(top).toBeDefined();
    expect(behind).toBeDefined();
    expect(new Set([top?.tint, behind?.tint])).toEqual(new Set([materialColor('oak'), materialColor('birch')]));
    expect(oak).not.toBe(birch);
  });
});
