/**
 * T-1424: the room value, quality roll and workshop numbers of 14 and 12 at literal values. 12's
 * tuning table against its constants; one quality roll (12 § Quality) for workshops, engraving and
 * 07's plants; the room tiers at their bounds; each term of a room's score (14 § Rooms and
 * quality); deconstruction at half the build time, a drawbridge's by its tiles; a pallet laid with
 * no skill; a melt's 60%; work orders of 1 to 999.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { buildKey, deconstructKey, type BuildingsReader, type BuildingsSystem } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import { rollQuality as engravingRoll, type TerrainSystem } from '@systems/terrain';
import * as W from '@systems/workshops/constants';
import { bestQuality, qualityForRoll, rollQuality } from '@systems/workshops/quality';
import type { WorkshopsSystem } from '@systems/workshops';
import { TestWorld } from '../scenarios/test-world';
import { tuningConstants } from './system-constants';

const Z = 25;

describe('T-1424 12 § Tuning constants mirror the constants file', () => {
  it('every numeric row of 12 is its constant\'s value', () => {
    const rows = tuningConstants('02-systems/12-workshops-and-professions.md');
    expect(rows.length).toBeGreaterThanOrEqual(13);
    const values = W as unknown as Record<string, number>;
    for (const row of rows) expect([row.name, values[row.name]]).toEqual([row.name, row.value]);
  });
});

describe('T-1424 one quality roll: skill × 5 to level 10, × 2 above, + rng(0, 40), tiers at 30/55/75/90/105', () => {
  /** A stream whose next `int` is `draw`, checking it is asked for 0 … 40. */
  const fixed = (draw: number): { int(lo: number, hi: number): number } => ({
    int(lo: number, hi: number): number { expect([lo, hi]).toEqual([0, 40]); return draw; },
  });

  it('levels 0, 5 and 10 on fixed draws', () => {
    // Level 0: the draw alone.
    expect([0, 29, 30, 40].map((d) => rollQuality(0, fixed(d)))).toEqual([0, 0, 1, 1]);
    // Level 5: 25 + the draw; a draw of 30 rolls 55, fine.
    expect([0, 4, 5, 29, 30, 40].map((d) => rollQuality(5, fixed(d)))).toEqual([0, 0, 1, 1, 2, 2]);
    // Level 10: 50 + the draw.
    expect([0, 4, 5, 24, 25, 39, 40].map((d) => rollQuality(10, fixed(d)))).toEqual([1, 1, 2, 2, 3, 3, 4]);
    // Level 17: 64 + the draw; level 18, 66 + the draw, is the first a masterwork comes to.
    expect(qualityForRoll(17, 40)).toBe(4);
    expect([38, 39].map((d) => qualityForRoll(18, d))).toEqual([4, 5]);
    expect([0, 5, 10, 13, 17, 18, 20].map(bestQuality)).toEqual([1, 2, 4, 4, 4, 5, 5]);
  });

  it('engraving (03) and plants (07) roll by 12\'s function', () => {
    expect(engravingRoll).toBe(rollQuality);
    for (const level of [0, 5, 10, 20]) for (const draw of [0, 17, 30, 40]) {
      expect(engravingRoll(level, fixed(draw) as never)).toBe(qualityForRoll(level, draw));
    }
  });
});

function roomsOf(w: TestWorld): BuildingsSystem['rooms'] {
  return (w.game.world.scheduler.byId('14') as BuildingsSystem).rooms;
}

describe('T-1424 room tiers at 20, 60, 150, 400 and 1,000 (14 § Rooms and quality)', () => {
  it('each bound is the first score of its tier', () => {
    const rooms = roomsOf(new TestWorld({ seed: 't1424-tiers', world: 'flat-test', embark: 'none' }));
    const at = (scores: number[]): number[] => scores.map((s) => rooms.tierOf(s));
    expect(at([0, 19.9, 20, 59, 60])).toEqual([0, 0, 1, 1, 2]);
    expect(at([149, 149.9, 150])).toEqual([2, 2, 3]);
    expect(at([399, 400])).toEqual([3, 4]);
    expect(at([999, 1000, 5000])).toEqual([4, 5, 5]);
  });
});

describe('T-1424 a room\'s score term by term', () => {
  it('tiles, walls and furniture at literal values', () => {
    const w = new TestWorld({ seed: 't1424-score', world: 'flat-test', embark: 'none' });
    const materials = w.game.registry.table('materials');
    w.digRoom(30, 30, Z, 5, 2);
    for (let y = 29; y <= 32; y += 1) for (let x = 29; x <= 35; x += 1) w.discover(w.index(x, y, Z));
    const tiles: TileIndex[] = [];
    for (let y = 30; y <= 31; y += 1) for (let x = 30; x <= 34; x += 1) tiles.push(w.index(x, y, Z));
    const [natural, smoothed, engraved, granite, iron] = tiles as [TileIndex, TileIndex, TileIndex, TileIndex, TileIndex];
    const engravings = (w.game.world.scheduler.byId('03') as TerrainSystem).core.engravings;
    w.map.setFlag(smoothed, TileFlag.Smoothed, true);
    w.map.setFlag(engraved, TileFlag.Smoothed, true);
    w.map.setFlag(engraved, TileFlag.Engraved, true);
    engravings.set(engraved, { quality: 4, engraverId: 0, motif: 0 });
    w.carve(granite, TileKind.Floor, materials.index('granite'));
    w.map.setFlag(granite, TileFlag.Constructed, true);
    w.carve(iron, TileKind.Floor, materials.index('iron'));
    w.map.setFlag(iron, TileFlag.Constructed, true);
    // Walls of the border: one smoothed, one engraved at quality 4, the rest rough.
    const smoothWall = w.index(31, 29, Z);
    const engravedWall = w.index(32, 29, Z);
    expect(w.map.kindAt(smoothWall)).toBe(TileKind.Wall);
    w.map.setFlag(smoothWall, TileFlag.Smoothed, true);
    w.map.setFlag(engravedWall, TileFlag.Smoothed, true);
    w.map.setFlag(engravedWall, TileFlag.Engraved, true);
    engravings.set(engravedWall, { quality: 4, engraverId: 0, motif: 0 });
    const zone = w.zone('barracks', tiles);
    const parts = (): { tiles: number; walls: number; furniture: number; size: number } =>
      w.readers.of<BuildingsReader>('14').roomScore(zone)?.parts as never;
    // Rough stone 1; smoothed 3; engraved 3 + quality 4; a granite floor built its value 2; an iron
    // one a bar's value (15) / 5 = 3; the five rough tiles of the second row 1 each.
    expect(natural).toBe(tiles[0]);
    expect(parts().tiles).toBe(1 + 3 + 7 + 2 + 3 + 5);
    // Smoothed 2; engraved 2 + quality / 2 = 4; rough 0.
    expect(parts().walls).toBe(2 + 4);
    expect(parts().size).toBe(10);
    expect(parts().furniture).toBe(0);
    // A fine granite chair (value 3 × 2 × 1.5 = 9) counts a tenth of its value; a fine granite statue
    // (12 × 2 × 1.5 = 36) twice that; a poor chair nothing.
    const items = w.readers.of<ItemsReader>('13');
    const linked = (type: string, quality: number, at: TileIndex): EntityId => {
      const item = w.spawnItem(type, 'granite', w.index(40, 40, Z + 7), 1, quality);
      w.build(type, at, 'granite', 0, item);
      return item;
    };
    const chair = linked('chair', 2, tiles[5] as TileIndex);
    expect(items.value(chair)).toBe(9);
    expect(parts().furniture).toBeCloseTo(0.9, 9);
    const statue = linked('statue', 2, tiles[6] as TileIndex);
    expect(items.value(statue)).toBe(36);
    expect(parts().furniture).toBeCloseTo(0.9 + 7.2, 9);
    linked('chair', 0, tiles[7] as TileIndex);
    expect(parts().furniture).toBeCloseTo(0.9 + 7.2, 9);
  });
});

describe('T-1424 deconstruction takes half the build time', () => {
  it('a carpenter\'s workshop (200 ticks) comes down in 100; a 2-tile drawbridge builds in 2 × 60 and comes down in 60', () => {
    const w = new TestWorld({ seed: 't1424-deconstruct', world: 'flat-test', embark: 'none' });
    const jobs = (): JobsReader => w.readers.of<JobsReader>('11');
    const carpenter = w.build('carpenter', w.index(20, 20, 32), 'oak');
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: carpenter })).toEqual({ ok: true });
    w.step(1);
    expect(jobs().byKey(deconstructKey(carpenter))?.data['buildTicks']).toBe(100);

    const open = w.index(51, 40, 32);
    w.game.world.services.terrain.setKind(open, TileKind.Open, 0);
    const placed = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge', origin: w.index(50, 40, 32),
      width: 2, height: 1, orientation: 0, materialChoice: 'granite' });
    expect(placed.ok).toBe(true);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const bridge = system.lastPlacedBuilding;
    w.step(1);
    expect(jobs().byKey(buildKey(bridge))?.data['buildTicks']).toBe(120);
    system.completeNow(bridge, w.game.registry.table('materials').index('granite'));
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: bridge })).toEqual({ ok: true });
    w.step(1);
    expect(jobs().byKey(deconstructKey(bridge))?.data['buildTicks']).toBe(60);
  });

  it('a pallet is laid with no skill: its build job names none', () => {
    const w = new TestWorld({ seed: 't1424-pallet', world: 'flat-test', embark: 'none' });
    const placed = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'pallet', origin: w.index(20, 20, 32), orientation: 0, materialChoice: 0 });
    expect(placed.ok).toBe(true);
    const pallet = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
    w.step(1);
    const job = w.readers.of<JobsReader>('11').byKey(buildKey(pallet));
    expect(job?.data['labor']).toBe('hauling');
    expect(job?.data['skill']).toBe('');
  });
});

describe('T-1424 a melt returns 60% of the bars, rounded down', () => {
  /** The bars a marked stack of `count` iron `type` melts to (12 § Melting: a bar costs one, a weapon or armor its row's bars). */
  function meltBars(type: string, count: number): number {
    const w = new TestWorld({ seed: `t1424-melt-${type}-${count}`, world: 'flat-test', embark: 'none' });
    const smelter = w.build('smelter', w.index(16, 16, 32));
    const worker = w.spawnDwarf({ at: w.index(20, 16, 32), skills: { smelting: 20 } });
    w.step(1);
    const bars = w.spawnItem(type, 'iron', w.index(20, 17, 32), count);
    expect(w.readers.of<ItemsReader>('13').get(bars)?.count).toBe(count);
    const fuel = w.spawnItem('charcoal_bar', 'charcoal', w.index(20, 18, 32));
    expect(w.game.world.applyCommand({ type: 'MeltItem', itemId: bars, on: true })).toEqual({ ok: true });
    const before = new Set(w.game.world.entities.with(C.Item));
    const ctx = { world: w.game.world, registry: w.game.registry, spawn: w.game.world.services.spawn,
      emit: (event: Parameters<typeof w.game.world.emit>[0]) => w.game.world.emit(event) } as unknown as TickContext;
    const op = (w.game.world.scheduler.byId('12') as WorkshopsSystem).operator;
    op.producer().onComplete?.({ id: 0, workerId: worker, target: { kind: 'building', ref: smelter },
      inputs: [{ filter: {}, count: 1, reserved: [bars], delivered: [bars] },
        { filter: {}, count: 1, reserved: [fuel], delivered: [fuel] }],
      data: { recipe: 'melt_metal_item', orderIndex: -1, globalOrder: false } } as unknown as Job, ctx);
    const items = w.readers.of<ItemsReader>('13');
    return w.game.world.entities.with(C.Item).filter((id) => !before.has(id))
      .reduce((n, id) => n + (items.get(id)?.count ?? 0), 0);
  }

  it('a stack of 5 bars gives 3, of 2 gives 1; a 4-bar breastplate 2, a 3-bar mail shirt 1, a 2-bar axe 1', () => {
    expect(meltBars('bar', 5)).toBe(3);
    expect(meltBars('bar', 2)).toBe(1);
    expect(meltBars('breastplate', 1)).toBe(2);
    expect(meltBars('mail_shirt', 1)).toBe(1);
    expect(meltBars('axe', 1)).toBe(1);
  });
});

describe('T-1424 a work order\'s quantity and threshold run 1 to 999 (12 § Work orders)', () => {
  it('1 and 999 are taken, 0 and 1,000 refused', () => {
    const w = new TestWorld({ seed: 't1424-orders', world: 'flat-test', embark: 'none' });
    const smelter = w.build('smelter', w.index(16, 16, 32));
    w.step(1);
    const add = (order: Record<string, unknown>): boolean =>
      w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: smelter, order: { recipeId: 'smelt_hematite', ...order } } as never).ok;
    expect(add({ remaining: 1, mode: 'once' })).toBe(true);
    expect(add({ remaining: 999, mode: 'once' })).toBe(true);
    expect(add({ remaining: 0, mode: 'once' })).toBe(false);
    expect(add({ remaining: 1000, mode: 'once' })).toBe(false);
    expect(add({ mode: 'maintain', threshold: 999 })).toBe(true);
    expect(add({ mode: 'maintain', threshold: 1 })).toBe(true);
    expect(add({ mode: 'maintain', threshold: 1000 })).toBe(false);
    expect(add({ mode: 'maintain', threshold: 0 })).toBe(false);
  });
});

describe('T-1424 a raised drawbridge drops what stands over a shaft of 3 open levels (14 § Mechanisms)', () => {
  /** Where a goblin on the deck's open tile ends when the bridge raises over a shaft `depth` levels deep. */
  function raisedOver(depth: number): { z: number; fell: boolean } {
    const w = new TestWorld({ seed: `t1424-shaft-${depth}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const terrain = w.game.world.services.terrain;
    for (let k = 0; k <= depth; k += 1) terrain.setKind(w.index(51, 40, 32 - k), TileKind.Open, 0);
    const placed = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge', origin: w.index(50, 40, 32),
      width: 2, height: 1, orientation: 0, materialChoice: 'granite' });
    expect(placed.ok).toBe(true);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const bridge = system.lastPlacedBuilding;
    system.completeNow(bridge, w.game.registry.table('materials').index('granite'));
    const goblin = w.spawnCreature('gloam_warrior', w.index(51, 40, 32), 'hostile:gloam');
    const plate = w.build('pressure_plate', w.index(40, 40, 32), 'granite');
    const p = w.game.world.entities.get(plate, C.Building)!;
    w.game.world.entities.add(plate, C.Building, { ...p, linkedIds: [bridge] });
    w.game.world.emit({ type: 'MechanismTriggered', sourceId: plate, on: true });
    w.until(() => w.readers.of<BuildingsReader>('14').mechanismState(bridge) === 'raised', 130);
    w.step(5);
    const at = w.game.world.entities.get(goblin, C.Position);
    return { z: at?.z ?? -1, fell: (at?.z ?? 32) < 32 };
  }

  it('2 open levels below: moved aside; 3: it falls', () => {
    expect(raisedOver(2)).toEqual({ z: 32, fell: false });
    expect(raisedOver(3).fell).toBe(true);
  });
});
