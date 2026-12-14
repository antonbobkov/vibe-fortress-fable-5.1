/**
 * T-1199 and T-1187: loose items that the floor under them swallowed (23 § Graphical mode › Items).
 *
 * - T-1199: a stone dug from a hall's rock lay on that rock's floor in the floor's own colour, its
 *   fill lost in the floor and only its dark outline left. Off a stockpile, an item drawn in its
 *   floor's own colour is drawn at `ISO_OWN_FLOOR_ITEM_LIFT` of it; on another floor, as before; on a
 *   stockpile it takes the stockpile's shade alone.
 * - T-1187: coal on a stockpile was drawn at `ISO_STOCKPILE_GOODS_SHADE` of near black, a hole in the
 *   floor. A dark item (`rimColor`, as a dark creature's) is not shaded and has a lit rim wherever it
 *   lies; every other good on a stockpile keeps its shade.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_OWN_FLOOR_ITEM_LIFT, ISO_STOCKPILE_GOODS_SHADE } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { brighten, Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import { rimColor } from '@render/sprites/tint';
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

class Hall {
  readonly w = new TestWorld({ seed: 't1199', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  at(x: number, y: number): TileIndex {
    return this.w.index(x, y, Z);
  }

  /** A floor of `material` on the tile. */
  floor(x: number, y: number, material: string): void {
    this.w.carve(this.at(x, y), TileKind.Floor, registry.table('materials').index(material));
  }

  list(): DrawList {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(0));
    camera.centreOn(22, 20, Z);
    return this.renderer.build({ readers: this.w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  }

  /** The static sprite ops of `frames` anchored on the tile. */
  ops(list: DrawList, frames: Set<number>, x: number, y: number): SpriteOp[] {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(640, 480);
    camera.turnBy(toTurn(0));
    camera.centreOn(22, 20, Z);
    const p = camera.projection;
    const { u, v } = p.viewOf(x, y);
    const a = p.projectView(u + 0.5, v + 0.5, Z);
    const all: readonly DrawOp[] = list.levels.find((l) => l.z === Z)?.layers.flatMap((l) => l.ops) ?? [];
    return all.filter((op): op is SpriteOp => op.kind === 'sprite' && frames.has(op.frame.id) && op.x === a.sx && op.y === a.sy);
  }
}

describe('T-1199 a stone on a floor of its own rock is drawn lighter', () => {
  it('a granite stone on a granite floor is drawn at ISO_OWN_FLOOR_ITEM_LIFT of granite; on a sandstone floor in granite', () => {
    const h = new Hall();
    h.floor(20, 20, 'granite');
    h.floor(24, 20, 'sandstone');
    h.w.spawnItem('raw_stone', 'granite', h.at(20, 20), 1);
    h.w.spawnItem('raw_stone', 'granite', h.at(24, 20), 1);
    const stones = framesOf('item:raw_stone', ['idle']);
    const list = h.list();
    const granite = materialColor('granite');
    expect(h.ops(list, stones, 20, 20).map((op) => [op.tint, op.rim])).toEqual([[brighten(granite, ISO_OWN_FLOOR_ITEM_LIFT), undefined]]);
    expect(h.ops(list, stones, 24, 20).map((op) => [op.tint, op.rim])).toEqual([[granite, undefined]]);
  });

  it("on a stockpile's tile of its own rock it takes the stockpile's shade alone", () => {
    const h = new Hall();
    h.floor(20, 20, 'granite');
    h.w.zone('stockpile', [h.at(20, 20)]);
    h.w.spawnItem('stone_block', 'granite', h.at(20, 20), 1);
    const blocks = framesOf('item:stone_block', ['idle']);
    expect(h.ops(h.list(), blocks, 20, 20).map((op) => op.tint)).toEqual([brighten(materialColor('granite'), ISO_STOCKPILE_GOODS_SHADE)]);
  });
});

describe('T-1187 dark goods keep off the black', () => {
  it('coal on a stockpile is not shaded and has a lit rim; coal off it has the rim too; a granite block there is shaded, with no rim', () => {
    const h = new Hall();
    h.floor(20, 20, 'granite');
    h.floor(21, 20, 'granite');
    h.floor(24, 20, 'granite');
    h.w.zone('stockpile', [h.at(20, 20), h.at(21, 20)]);
    h.w.spawnItem('raw_stone', 'bituminous_coal', h.at(20, 20), 1);
    h.w.spawnItem('stone_block', 'sandstone', h.at(21, 20), 1);
    h.w.spawnItem('raw_stone', 'bituminous_coal', h.at(24, 20), 1);
    const stones = framesOf('item:raw_stone', ['idle']);
    const blocks = framesOf('item:stone_block', ['idle']);
    const list = h.list();
    const coal = materialColor('bituminous_coal');
    const rim = rimColor(coal, palette.color('text'));
    expect(rim).not.toBeNull();
    expect(h.ops(list, stones, 20, 20).map((op) => [op.tint, op.rim])).toEqual([[coal, rim]]);
    expect(h.ops(list, stones, 24, 20).map((op) => [op.tint, op.rim])).toEqual([[coal, rim]]);
    expect(h.ops(list, blocks, 21, 20).map((op) => [op.tint, op.rim])).toEqual([[brighten(materialColor('sandstone'), ISO_STOCKPILE_GOODS_SHADE), undefined]]);
  });

  it('an op with no rim carries no rim field, so the static layers of goods that are not dark are as before', () => {
    const h = new Hall();
    h.w.spawnItem('stone_block', 'sandstone', h.at(21, 20), 1);
    const blocks = framesOf('item:stone_block', ['idle']);
    const [op] = h.ops(h.list(), blocks, 21, 20);
    expect(op).toBeDefined();
    expect('rim' in (op as SpriteOp)).toBe(false);
  });
});
