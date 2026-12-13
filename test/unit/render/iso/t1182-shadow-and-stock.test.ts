/**
 * T-1182: in a big stockpile the dwarves are no longer lost among goods their own size and colour
 * (23 § Graphical mode › Creatures, Items).
 *
 * - Every creature standing (not lying or asleep, not in a liquid) has a soft dark ground shadow,
 *   `fx:shadow`: two black diamonds at `ISO_CREATURE_SHADOW_ALPHA`, at its own anchor, before its
 *   body, as one picture with it (a whole sprite at full opacity).
 * - Goods on a stockpile's tile are drawn at `ISO_STOCKPILE_GOODS_SHADE` of their colour, the same
 *   goods elsewhere as before; the shade is in the static layer's op, so no frame works it out
 *   again and the backend draws it from a tinted frame it keeps.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_CREATURE_SHADOW_ALPHA, ISO_STOCKPILE_GOODS_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { brighten, Palette } from '@render/palette';
import { SHADOW_KEY, SHADOW_OP_ALPHA } from '@render/sprites/art/ground-shadow';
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

function materialColor(id: string): number {
  return palette.color(registry.table<{ id: string; color: string }>('materials').byId(id)?.color as string);
}

class Field {
  readonly w = new TestWorld({ seed: 't1182', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(x: number, y: number): TileIndex {
    return this.w.index(x, y, Z);
  }

  camera(): IsoCamera {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(0));
    camera.centreOn(22, 20, Z);
    return camera;
  }

  list(): DrawList {
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera: this.camera(), marks: [], animMs: 0 });
  }

  anchor(x: number, y: number): { sx: number; sy: number } {
    const p = this.camera().projection;
    const { u, v } = p.viewOf(x, y);
    return p.projectView(u + 0.5, v + 0.5, Z);
  }
}

function moving(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.moving ?? [];
}

function statics(list: DrawList): readonly DrawOp[] {
  return list.levels.find((l) => l.z === Z)?.layers.flatMap((l) => l.ops) ?? [];
}

describe('T-1182 a ground shadow under every standing creature', () => {
  it('a standing dwarf draws fx:shadow at its own anchor, untinted and at SHADOW_OP_ALPHA, just before its body', () => {
    const f = new Field();
    f.w.spawnDwarf({ at: f.at(20, 20), name: 'Dain Wolfcrown' });
    const ops = moving(f.list());
    const shadows = framesOf(SHADOW_KEY, ['idle']);
    const body = framesOf('dwarf:body/adult', ['idle', 'walk']);
    const shadow = ops.filter((op): op is SpriteOp => op.kind === 'sprite' && shadows.has(op.frame.id));
    expect(shadow).toHaveLength(1);
    const s = shadow[0] as SpriteOp;
    const b = ops.find((op): op is SpriteOp => op.kind === 'sprite' && body.has(op.frame.id)) as SpriteOp;
    expect(b).toBeDefined();
    expect([s.x, s.y, s.tint, s.alpha, s.clip]).toEqual([b.x, b.y, null, SHADOW_OP_ALPHA, undefined]);
    // At less than whole, so a canvas backend does not draw it as one picture with the body's layers (T-1160).
    expect(s.alpha).toBeLessThan(1);
    expect(ops.indexOf(s)).toBeLessThan(ops.indexOf(b));
    // The anchor lies on the tile's floor, in the middle of the shadow.
    expect([s.frame.anchor.x, s.frame.anchor.y]).toEqual([8, 4]);
  });

  it('is two black diamonds, each at ISO_CREATURE_SHADOW_ALPHA, the inner one over the outer', () => {
    const f = atlas.frame(atlas.resolve(SHADOW_KEY), 'idle', 0, 0);
    const px = atlas.pixels(f);
    const at = (x: number, y: number): readonly number[] => Array.from(px.data.subarray((y * px.width + x) * 4, (y * px.width + x) * 4 + 4));
    // Drawn at SHADOW_OP_ALPHA: the outer ring at ISO_CREATURE_SHADOW_ALPHA, the middle at the two together.
    expect(SHADOW_OP_ALPHA).toBeCloseTo(1 - (1 - ISO_CREATURE_SHADOW_ALPHA) ** 2, 9);
    const { x, y } = f.anchor;
    expect(at(x, y)[3]).toBe(255);
    expect(((at(x - 7, y)[3] as number) / 255) * SHADOW_OP_ALPHA).toBeCloseTo(ISO_CREATURE_SHADOW_ALPHA, 2);
    expect(at(x, y).slice(0, 3)).toEqual([0, 0, 0]);
    // Nothing past the outer diamond: its corners clear.
    expect(at(0, 0)[3]).toBe(0);
    expect(at(px.width - 1, px.height - 1)[3]).toBe(0);
  });

  it('a dwarf lying (out cold) has none', () => {
    const f = new Field();
    const dwarf: EntityId = f.w.spawnDwarf({ at: f.at(20, 20), name: 'Dain Wolfcrown' });
    const body = f.w.game.world.entities.get(dwarf, C.Body);
    if (body === undefined) throw new Error('no body');
    f.w.game.world.entities.add(dwarf, C.Body, { ...body, conscious: false });
    const shadows = framesOf(SHADOW_KEY, ['idle', 'small']);
    expect(moving(f.list()).filter((op) => op.kind === 'sprite' && shadows.has(op.frame.id))).toEqual([]);
  });
});

describe('T-1182 goods on a stockpile a step darker', () => {
  it("a block on a stockpile's tile is drawn at ISO_STOCKPILE_GOODS_SHADE of its colour; the same block off it as before", () => {
    const f = new Field();
    f.w.zone('stockpile', [f.at(20, 20), f.at(21, 20)]);
    f.w.spawnItem('stone_block', 'granite', f.at(20, 20), 1);
    f.w.spawnItem('stone_block', 'granite', f.at(24, 20), 1);
    const blocks = framesOf('item:stone_block', ['idle']);
    const ops = statics(f.list());
    const at = (x: number, y: number): SpriteOp[] => {
      const a = f.anchor(x, y);
      return ops.filter((op): op is SpriteOp => op.kind === 'sprite' && blocks.has(op.frame.id) && op.x === a.sx && op.y === a.sy);
    };
    const granite = materialColor('granite');
    expect(at(20, 20).map((op) => op.tint)).toEqual([brighten(granite, ISO_STOCKPILE_GOODS_SHADE)]);
    expect(at(24, 20).map((op) => op.tint)).toEqual([granite]);
  });

  it('the shade is worked out when the layer is built: a still frame draws the same static layer again', () => {
    const f = new Field();
    f.w.zone('stockpile', [f.at(20, 20)]);
    f.w.spawnItem('stone_block', 'granite', f.at(20, 20), 1);
    const first = f.list().levels.find((l) => l.z === Z)?.layers ?? [];
    const again = f.list().levels.find((l) => l.z === Z)?.layers ?? [];
    expect(again.length).toBeGreaterThan(0);
    expect(again.map((l) => l.ops)).toEqual(first.map((l) => l.ops));
    for (let n = 0; n < first.length; n += 1) expect(again[n]?.ops).toBe(first[n]?.ops);
  });
});
