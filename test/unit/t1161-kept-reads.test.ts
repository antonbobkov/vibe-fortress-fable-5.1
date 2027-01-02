/**
 * The reads 13 and 11 keep or cut short for the reference fortress's items ticks (T-1161): each gives what the
 * full read gave.
 */
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { C, createEntityStore, type Position } from '@core/components';
import { Map3D, TileKind } from '@core/map3d';
import { SpatialIndex } from '@core/spatial';
import { CHUNK_SIZE } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { Reservations } from '@systems/items/stockpiles';
import { NO_KIND, TurnOrder, WaitingIndex } from '@systems/items/waiting';
import { itemSourceOf } from '@systems/jobs/items-adapter';
import { FIND_UNITS_FIRST } from '@systems/jobs/constants';
import type { ItemsApi } from '@core/system';
import type { ItemsReader } from '@systems/items';
import type { EntityReader } from '@core/readers';

describe('spatial: someAt and eachAt read a tile without allocating', () => {
  it('see only the entities on exactly that tile', () => {
    const map = new Map3D(20, 20, 2);
    const entities = createEntityStore();
    const spatial = new SpatialIndex(map, entities);
    const put = (tile: TileIndex, kind: 'creature' | 'item'): EntityId => {
      const id = entities.create(kind);
      entities.add<Position>(id, C.Position, map.unpack(tile));
      spatial.insert(id, tile);
      return id;
    };
    const t = map.index(3, 4, 0);
    const a = put(t, 'item');
    const b = put(t, 'creature');
    put(map.index(4, 4, 0), 'item');
    const isItem = (id: EntityId): boolean => id === a;
    expect(spatial.someAt(t, isItem)).toBe(true);
    expect(spatial.someAt(map.index(5, 4, 0), isItem)).toBe(false);
    const seen: EntityId[] = [];
    spatial.eachAt(t, (id) => seen.push(id));
    expect(seen.sort((x, y) => x - y)).toEqual([a, b].sort((x, y) => x - y));
    expect(seen.sort((x, y) => x - y)).toEqual(spatial.at(t).slice().sort((x, y) => x - y));
  });
});

describe('map: chunkWrites counts the writes of each chunk', () => {
  it('a kind, a designation or a building written on a tile counts for its chunk alone', () => {
    const map = new Map3D(CHUNK_SIZE * 2, CHUNK_SIZE, 1);
    const t = map.index(1, 1, 0);
    const other = map.chunkOf(map.index(CHUNK_SIZE + 1, 1, 0));
    const c = map.chunkOf(t);
    const before = map.chunkWrites[c] ?? 0;
    map.setKind(t, TileKind.Floor, 0);
    map.setBuildingAt(t, 7);
    expect(map.chunkWrites[c]).toBe(before + 2);
    expect(map.chunkWrites[other]).toBe(0);
  });
});

describe('reservations: what a container is promised', () => {
  it('follows the slot keys through set, delete and clear', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.boolean(), fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 6 }))), (ops) => {
      const r = new Reservations();
      r.set('t12', 1);
      for (const [add, c, item] of ops) {
        if (add) r.set(`c${c}:${item}`, 9);
        else r.delete(`c${c}:${item}`);
      }
      for (let c = 1; c <= 4; c += 1) {
        const expected = Array.from(r.keys()).filter((k) => k.startsWith(`c${c}:`)).map((k) => Number(k.slice(`c${c}:`.length)));
        expect(Array.from(r.promisedTo(c) ?? []).sort((x, y) => x - y)).toEqual(expected.sort((x, y) => x - y));
      }
      r.clear();
      expect(r.promisedTo(1)).toBeUndefined();
    }));
  });
});

describe('waiting goods by kind', () => {
  it('a turn walks the goods after its own in id order, round again, skipping those `keep` refuses', () => {
    const order = new TurnOrder([[2, 5, 9], [3, 7]], 5, (id) => id !== 7);
    const out: EntityId[] = [];
    for (let id = order.next(); id !== 0; id = order.next()) out.push(id);
    expect(out).toEqual([9, 2, 3, 5]);
  });

  it('keeps each good under its kind as goods join, leave and change', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 2 }))), (ops) => {
      const kinds = new Map<EntityId, number>();
      const members = new Set<EntityId>();
      const index = new WaitingIndex((id) => kinds.get(id) ?? NO_KIND, (id) => members.has(id));
      index.sync([]);
      for (const [op, id, kind] of ops) {
        if (op === 0 && !members.has(id)) {
          members.add(id);
          kinds.set(id, kind);
          index.add(id);
        } else if (op === 1 && members.has(id)) {
          members.delete(id);
          index.remove(id);
        } else if (op === 2) {
          kinds.set(id, kind);
          index.touch(id);
        } else if (op === 3) {
          index.freeze();
          kinds.set(id, (kind + 1) % 3);
          index.touch(id);
          index.thaw();
        }
      }
      for (let kind = 0; kind < 3; kind += 1) {
        const expected = Array.from(members).filter((id) => kinds.get(id) === kind).sort((a, b) => a - b);
        expect(index.ids(kind).filter((id) => index.holds(id, kind))).toEqual(expected);
        expect(index.find(kind, () => true) === undefined).toBe(expected.length === 0);
      }
    }));
  });

  it('holds no good over and over while the same goods leave and join and nobody reads a list', () => {
    const members = new Set<EntityId>();
    const index = new WaitingIndex((id) => id % 3, (id) => members.has(id));
    index.sync([]);
    for (let round = 0; round < 100; round += 1) {
      for (let id = 1; id <= 900; id += 1) { members.add(id); index.add(id); }
      for (let id = 1; id <= 900; id += 1) if (id > round || round < 99) { members.delete(id); index.remove(id); }
    }
    expect(index.entries).toBeLessThan(10_000);
    for (let kind = 0; kind < 3; kind += 1) {
      const expected = Array.from(members).filter((id) => id % 3 === kind);
      expect(index.ids(kind).filter((id) => index.holds(id, kind))).toEqual(expected);
    }
  });
});

describe('11: units are searched from the first matches when one of them holds them all', () => {
  /** A source over stacks found in this order; `asked` records each search's limit. */
  function source(counts: readonly number[]): { units: (n: number) => EntityId[]; asked: number[] } {
    const asked: number[] = [];
    const ids = counts.map((_, k) => k + 1);
    const reader = {
      findItems: (_f: unknown, limit: number): EntityId[] => {
        asked.push(limit);
        return ids.slice(0, limit);
      },
      get: (id: EntityId) => ({ count: counts[id - 1] ?? 0 }),
      tileOf: (id: EntityId) => id * 3,
    } as unknown as ItemsReader;
    const api = { split: (id: EntityId) => id + 1000 } as unknown as ItemsApi;
    const src = itemSourceOf(api, reader, {} as EntityReader, undefined, (a, b) => Math.abs(a - b));
    return { units: (n) => src.findUnits?.({ type: 1 }, n, 0, true) ?? [], asked };
  }

  it('reads no further than the first matches for a stack that holds the units', () => {
    const counts = [1, 5, ...Array.from({ length: 50 }, () => 1)];
    const s = source(counts);
    expect(s.units(3)).toEqual([1002]);
    expect(Math.max(...s.asked)).toBe(FIND_UNITS_FIRST);
  });

  it('chooses as the read of every match does', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 6 }), { maxLength: 30 }), fc.integer({ min: 1, max: 12 }), (counts, n) => {
      const short = source(counts).units(n);
      // The same stacks, from a reader that hands every match whatever the limit.
      const ids = counts.map((_, k) => k + 1);
      const reader = {
        findItems: (): EntityId[] => ids,
        get: (id: EntityId) => ({ count: counts[id - 1] ?? 0 }),
        tileOf: (id: EntityId) => id * 3,
      } as unknown as ItemsReader;
      const api = { split: (id: EntityId) => id + 1000 } as unknown as ItemsApi;
      const full = itemSourceOf(api, reader, {} as EntityReader, undefined, (a, b) => Math.abs(a - b)).findUnits?.({ type: 1 }, n, 0, true) ?? [];
      expect(short).toEqual(full);
    }));
  });
});
