/**
 * T-1161 pass 6: the reads 13 keeps or skips on the reference fortress's hours and new day, each giving what the full
 * read gave.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { Hauling } from '@systems/items';
import type { StockpileStore } from '@systems/items/stockpiles';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../scenarios/test-world';
import { rect } from '../scenarios/m1-helpers';

const Z = 32;

interface Board {
  readonly jobs: Map<number, Job>;
  create(key: string, spec: Record<string, unknown>): number;
  cancel(id: number, reason: string): void;
  exists(key: string): boolean;
  targeted(ref: EntityId): boolean;
}

interface HaulingInside {
  hasJob(id: EntityId): boolean;
  asideTile(from: TileIndex): TileIndex;
  asideBlocks: unknown;
  asideAnswers: unknown;
}

function world(seed: string): { w: TestWorld; apply: (cmd: Record<string, unknown>) => void; hauling: Hauling & HaulingInside; store: StockpileStore; destroy: (id: EntityId) => void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const apply = (cmd: Record<string, unknown>): void => { w.game.world.applyCommand(cmd as never); };
  const system = w.game.world.scheduler.byId('13') as unknown as { hauling: Hauling & HaulingInside; stockpiles: StockpileStore; core: { destroy(id: EntityId, reason: string): void } };
  return { w, apply, hauling: system.hauling, store: system.stockpiles, destroy: (id) => system.core.destroy(id, 'test') };
}

describe('T-1161 pass 6: a job asked of an item by its target first', () => {
  it('the board names an entity targeted exactly while a job of an entity target names it', () => {
    const { w } = world('t1161-targeted');
    const board = w.game.world.services.jobs as unknown as Board;
    const items = Array.from({ length: 12 }, (_, k) => w.spawnItem('log', 'oak', w.index(10 + k, 10, Z)));
    const made: number[] = [];
    items.forEach((id, k) => {
      if (k % 3 === 2) return;
      made.push(board.create(`haul:${id}`, { type: 'haul_to_stockpile', target: { kind: 'entity', ref: id }, workTile: w.index(10 + k, 12, Z), inputs: [] }));
    });
    // A job of a tile target names no entity, even one whose id is the tile's index.
    board.create('test:tile', { type: 'haul_to_stockpile', target: { kind: 'tile', ref: items[2] as number }, workTile: w.index(5, 5, Z), inputs: [] });
    board.cancel(made[1] as number, 'test');
    const named = (ref: EntityId): boolean => Array.from(board.jobs.values()).some((j) => j.target.kind !== 'tile' && j.target.ref === ref);
    for (const id of items) {
      expect(board.targeted(id)).toBe(named(id));
      expect(board.targeted(id) || !board.exists(`haul:${id}`)).toBe(true);
    }
  });

  it("hauling's hasJob answers as the haul and dump keys do, through a fortress's hauls", () => {
    const { w, apply, hauling } = world('t1161-hasjob');
    const pile = w.zone('stockpile', rect(w, 10, 10, Z, 3, 3));
    apply({ type: 'SetStockpileFilter', zoneId: pile, filter: 'wood' });
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const items = Array.from({ length: 30 }, (_, k) => w.spawnItem(k % 2 === 0 ? 'log' : 'raw_stone', k % 2 === 0 ? 'oak' : 'granite', w.index(20 + (k % 10), 24 + Math.floor(k / 10), Z)));
    const board = w.game.world.services.jobs as unknown as Board;
    let withJob = 0;
    for (let t = 0; t < 60; t += 1) {
      w.step(5);
      for (const id of items) {
        const keyed = board.exists(`haul:${id}`) || board.exists(`dump:${id}`);
        expect(hauling.hasJob(id)).toBe(keyed);
        if (keyed) withJob += 1;
      }
    }
    expect(withJob).toBeGreaterThan(0);
  });
});

describe('T-1161 pass 6: the tiles out of the way kept but for their items', () => {
  it('asideTile answers as a fresh read while items come and go on the tiles about a stockpile', () => {
    const { w, apply, hauling, destroy } = world('t1161-aside');
    const pile = w.zone('stockpile', rect(w, 20, 20, Z, 3, 3));
    apply({ type: 'SetStockpileFilter', zoneId: pile, filter: 'wood' });
    const from = rect(w, 20, 20, Z, 3, 3);
    // Ring the stockpile with goods, leaving a few tiles out of the way, then fill and empty them.
    const ring: EntityId[] = [];
    for (let y = 17; y < 26; y += 1) {
      for (let x = 17; x < 26; x += 1) {
        if (x >= 20 && x < 23 && y >= 20 && y < 23) continue;
        if ((x + y) % 5 === 0) continue;
        ring.push(w.spawnItem('raw_stone', 'granite', w.index(x, y, Z)));
      }
    }
    const fresh = (t: TileIndex): TileIndex => {
      hauling.asideBlocks = null;
      hauling.asideAnswers = null;
      return hauling.asideTile(t);
    };
    const check = (): void => {
      const kept = from.map((t) => hauling.asideTile(t));
      expect(kept).toEqual(from.map((t) => fresh(t)));
    };
    check();
    const extra: EntityId[] = [];
    for (let y = 17; y < 26; y += 1) {
      for (let x = 17; x < 26; x += 1) {
        if ((x + y) % 5 !== 0 || (x >= 20 && x < 23 && y >= 20 && y < 23)) continue;
        w.step(1);
        // Read the kept blocks before the change, so that they are kept across it.
        from.forEach((t) => hauling.asideTile(t));
        extra.push(w.spawnItem('raw_stone', 'granite', w.index(x, y, Z)));
        w.step(1);
        check();
      }
    }
    for (const id of [...extra, ...ring.slice(0, 20)]) {
      w.step(1);
      from.forEach((t) => hauling.asideTile(t));
      destroy(id);
      w.step(1);
      check();
    }
  });
});

describe("T-1161 pass 6: a stockpile filter's answer kept by kind", () => {
  it('accepts and belongs answer as a fresh read as the filters change', () => {
    const { w, apply, store } = world('t1161-filter');
    const wood = w.zone('stockpile', rect(w, 10, 10, Z, 2, 2));
    const stone = w.zone('stockpile', rect(w, 20, 10, Z, 2, 2));
    apply({ type: 'SetStockpileFilter', zoneId: wood, filter: 'wood' });
    apply({ type: 'SetStockpileFilter', zoneId: stone, filter: 'stone' });
    const goods = [
      w.spawnItem('log', 'oak', w.index(30, 30, Z)), w.spawnItem('raw_stone', 'granite', w.index(31, 30, Z)),
      w.spawnItem('drink', 'ale', w.index(32, 30, Z)), w.spawnItem('easy_meal', 'meal', w.index(33, 30, Z)),
      w.spawnItem('stone_block', 'granite', w.index(34, 30, Z)),
    ];
    const answers = (): boolean[] => [wood, stone].flatMap((sp) => goods.flatMap((id) => [store.accepts(sp, id), store.belongs(sp, id)]));
    const fresh = (): boolean[] => {
      (store as unknown as { filterKept: unknown }).filterKept = null;
      return answers();
    };
    expect(answers()).toEqual(fresh());
    for (const filter of ['food', 'drink', 'stone', 'furniture', 'wood']) {
      answers();
      apply({ type: 'SetStockpileFilter', zoneId: stone, filter });
      expect(answers()).toEqual(fresh());
      expect(w.game.world.entities.get(stone, C.Stockpile)).toBeDefined();
    }
  });
});
