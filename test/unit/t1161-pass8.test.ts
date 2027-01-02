/**
 * T-1161 pass 8: the entity store's sorted lists merged in at the next read, `Item` and `Container` held in arrays by
 * slot, and 13's wants set compacted only between the ids that left it; each reads as the eager bookkeeping did.
 */
import { describe, expect, it } from 'vitest';
import { C, createEntityStore } from '@core/components';
import { DenseComponentStore, ENTITY_KINDS, MapComponentStore, SortedIndexList, entityIndex, type EntityKind } from '@core/entities';
import { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { rect } from '../scenarios/m1-helpers';
import { HeadlessGame } from '@app/headless';
import { loadGame, saveGame } from '@app/game-save';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs/reader';
import { RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';

describe('T-1161 pass 8: the sorted index lists', () => {
  it('reads the members ascending, each once, whatever came and went since the last read', () => {
    const rng = new RngStream(1161);
    const members = new Set<number>();
    const list = new SortedIndexList((i) => members.has(i));
    for (let step = 0; step < 4_000; step += 1) {
      const i = rng.int(0, 300);
      if (members.has(i)) {
        members.delete(i);
        list.delete(i);
      } else {
        members.add(i);
        list.add(i);
      }
      expect(list.size).toBe(members.size);
      // Reads now and then, after a few changes (spliced) or many (merged).
      if (rng.int(0, step % 3 === 0 ? 50 : 3) === 0) expect([...list.read()]).toEqual([...members].sort((a, b) => a - b));
    }
    expect([...list.read()]).toEqual([...members].sort((a, b) => a - b));
  });

  it('keeps no endless list of changes for a list that nobody reads, and still reads right', () => {
    const rng = new RngStream(1163);
    const members = new Set<number>();
    const list = new SortedIndexList((i) => members.has(i));
    let most = 0;
    for (let step = 0; step < 20_000; step += 1) {
      const i = rng.int(0, 300);
      // The owner tells of a change before it is made, or after.
      const early = step % 2 === 0;
      if (members.has(i)) {
        if (early) list.delete(i);
        members.delete(i);
        if (!early) list.delete(i);
      } else {
        if (early) list.add(i);
        members.add(i);
        if (!early) list.add(i);
      }
      most = Math.max(most, list.pending);
    }
    expect(most).toBeLessThan(2_000);
    expect(list.size).toBe(members.size);
    expect([...list.read()]).toEqual([...members].sort((a, b) => a - b));
  });

  it('gives each kind and each component its entities ascending as the eager lists did', () => {
    const rng = new RngStream(1162);
    const store = createEntityStore();
    const live = new Map<EntityId, EntityKind>();
    const withItem = new Set<EntityId>();
    for (let step = 0; step < 3_000; step += 1) {
      const roll = rng.int(0, 9);
      const ids = [...live.keys()];
      if (roll < 4 || ids.length === 0) {
        const kind = ENTITY_KINDS[rng.int(0, 2)] as EntityKind;
        const id = store.create(kind);
        live.set(id, kind);
        if (kind === 'item') {
          store.add(id, C.Item, { type: 1 } as never);
          withItem.add(id);
        }
      } else if (roll < 7) {
        const id = ids[rng.int(0, ids.length - 1)] as EntityId;
        store.destroy(id);
        live.delete(id);
        withItem.delete(id);
      } else {
        const id = ids[rng.int(0, ids.length - 1)] as EntityId;
        if (withItem.has(id)) {
          store.remove(id, C.Item);
          withItem.delete(id);
        } else {
          store.add(id, C.Item, { type: 2 } as never);
          withItem.add(id);
        }
      }
      if (rng.int(0, 20) === 0 || step === 2_999) {
        const bySlot = (a: EntityId, b: EntityId): number => entityIndex(a) - entityIndex(b);
        for (const kind of ['creature', 'item', 'building'] as const) {
          const want = [...live].filter(([, k]) => k === kind).map(([id]) => id).sort(bySlot);
          expect(store.ofKind(kind)).toEqual(want);
          expect(store.countOfKind(kind)).toBe(want.length);
          const seen: EntityId[] = [];
          store.each(kind, (id) => seen.push(id));
          expect(seen).toEqual(want);
        }
        expect(store.with(C.Item)).toEqual([...withItem].sort(bySlot));
        expect(store.store(C.Item).size).toBe(withItem.size);
      }
    }
  });

  it('holds a value by slot as the map store does', () => {
    const rng = new RngStream(1163);
    const dense = new DenseComponentStore<{ v: number }>();
    const map = new MapComponentStore<{ v: number }>();
    for (let step = 0; step < 2_000; step += 1) {
      const i = rng.int(0, 500);
      if (rng.int(0, 2) === 0) expect(dense.remove(i)).toBe(map.remove(i));
      else {
        dense.set(i, { v: step });
        map.set(i, { v: step });
      }
      const j = rng.int(0, 600);
      expect(dense.has(j)).toBe(map.has(j));
      expect(dense.get(j)).toEqual(map.get(j));
      expect(dense.size).toBe(map.size);
    }
    expect(dense.indices()).toEqual(map.indices());
    dense.clear();
    expect(dense.size).toBe(0);
    expect(dense.indices()).toEqual([]);
  });
});

describe('T-1161 pass 8: the wants set after a pass', () => {
  it('drops exactly the goods that left, reading only between the lowest and highest of them', () => {
    const w = new TestWorld({ seed: 't1161-pass8', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const hauling = (w.game.world.scheduler.byId('13') as unknown as { hauling: unknown }).hauling as {
      wants: EntityId[];
      passLeaves(id: EntityId, homeless: boolean): void;
      settle(): void;
    };
    const rng = new RngStream(1164);
    for (let round = 0; round < 50; round += 1) {
      const all = new Set<number>();
      while (all.size < 200) all.add(rng.int(1, 5_000));
      const wants = [...all].sort((a, b) => a - b);
      hauling.wants.length = 0;
      hauling.wants.push(...wants);
      const leaving = wants.filter(() => rng.int(0, 4) === 0);
      for (const id of leaving) hauling.passLeaves(id, false);
      hauling.settle();
      expect(hauling.wants).toEqual(wants.filter((id) => !leaving.includes(id)));
    }
    hauling.wants.length = 0;
  });
});

describe('T-1161 pass 8: the tiles out of the way kept across the reservations of a tick', () => {
  it('asideTile answers as a fresh read while the tiles it gives are reserved one by one', () => {
    const w = new TestWorld({ seed: 't1161-pass8-aside', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const system = w.game.world.scheduler.byId('13') as unknown as {
      hauling: { asideTile(from: TileIndex): TileIndex; asideBlocks: unknown; asideAnswers: unknown; asideFreeKept: unknown };
      stockpiles: { reservations: { set(key: string, jobId: number): void; delete(key: string): boolean } };
    };
    const hauling = system.hauling;
    const reservations = system.stockpiles.reservations;
    const Z = 32;
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: w.zone('stockpile', rect(w, 20, 20, Z, 3, 3)), filter: 'wood' } as never);
    const from = rect(w, 20, 20, Z, 3, 3);
    // Goods about the stockpile, leaving some tiles out of the way.
    for (let y = 16; y < 27; y += 1) {
      for (let x = 16; x < 27; x += 1) {
        if ((x >= 20 && x < 23 && y >= 20 && y < 23) || (x * 7 + y) % 4 === 0) continue;
        w.spawnItem('raw_stone', 'granite', w.index(x, y, Z));
      }
    }
    w.step(1);
    const fresh = (t: TileIndex): TileIndex => {
      hauling.asideBlocks = null;
      hauling.asideAnswers = null;
      hauling.asideFreeKept = null;
      return hauling.asideTile(t);
    };
    const reserved: string[] = [];
    // Within the tick, as the items tick makes its jobs aside: each answer is reserved, and the next read must skip it.
    for (let k = 0; k < 30; k += 1) {
      const t = from[k % from.length] as TileIndex;
      const kept = hauling.asideTile(t);
      const want = fresh(t);
      expect(kept).toBe(want);
      if (kept < 0) break;
      expect(reserved).not.toContain(`t${kept}`);
      // Read the kept lists before the reservation, so that they are kept across it.
      from.forEach((f) => hauling.asideTile(f));
      reservations.set(`t${kept}`, 9_000 + k);
      reserved.push(`t${kept}`);
    }
    expect(reserved.length).toBeGreaterThan(5);
    for (const key of reserved) reservations.delete(key);
  });
});

describe("T-1161 pass 8: renown's portable terms written at the load", () => {
  it('a loaded game holds the terms at the cap and reads the wealth the saved one read', async () => {
    const a = new HeadlessGame({ seed: 't1161-pass8-load', world: 'flat-test', embark: 'default' });
    a.step(50);
    const before = a.world.readers.of<ItemsReader>('13').portableWealth(RENOWN_PORTABLE_CAP);
    const b = (await loadGame(await saveGame(a, { kind: 'manual' }))).game;
    const core = (b.world.scheduler.byId('13') as unknown as { core: { termsCap: number | null } }).core;
    expect(core.termsCap).toBe(RENOWN_PORTABLE_CAP);
    expect(b.world.readers.of<ItemsReader>('13').portableWealth(RENOWN_PORTABLE_CAP)).toEqual(before);
    a.step(200);
    b.step(200);
    expect(b.hash()).toBe(a.hash());
  });
});

describe("T-1161 pass 8: 11's jobs read without a copy", () => {
  it('peek gives the job get copies, and nothing a copy would not', () => {
    const w = new TestWorld({ seed: 't1161-pass8-peek', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const board = w.game.world.services.jobs as unknown as { create(key: string, spec: Record<string, unknown>): number };
    const reader = w.readers.of<JobsReader>('11');
    const ids = Array.from({ length: 5 }, (_, k) => board.create(`test:${k}`, { type: 'haul_to_stockpile', target: { kind: 'tile', ref: w.index(5 + k, 5, 32) }, workTile: w.index(5 + k, 6, 32), inputs: [], data: { slotKey: `t${k}` } }));
    for (const id of [...ids, 99_999]) expect(reader.peek(id)).toEqual(reader.get(id));
    expect(reader.peek(ids[0] as number)).toBe(reader.peek(ids[0] as number));
  });
});
