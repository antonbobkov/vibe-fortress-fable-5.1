import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { C, createEntityStore, type Position } from '@core/components';
import { NO_ENTITY } from '@core/entities';
import { Map3D } from '@core/map3d';
import { SpatialIndex, chebyshev } from '@core/spatial';
import { CHUNK_SIZE } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';

const W = 40;
const H = 40;
const D = 5;

function world(): { map: Map3D; entities: ReturnType<typeof createEntityStore>; spatial: SpatialIndex } {
  const map = new Map3D(W, H, D);
  const entities = createEntityStore();
  return { map, entities, spatial: new SpatialIndex(map, entities) };
}

function spawn(
  map: Map3D,
  entities: ReturnType<typeof createEntityStore>,
  spatial: SpatialIndex,
  tile: TileIndex,
  kind: 'creature' | 'item' = 'creature',
): EntityId {
  const id = entities.create(kind);
  entities.add<Position>(id, C.Position, map.unpack(tile));
  spatial.insert(id, tile);
  return id;
}

/**
 * T-1103's property: after random spawns, moves within and across chunks, destruction and reuse, the kind queries
 * agree with a scan of the live entities. One definition, so a recorded seed and path replay the same cases.
 */
const kindQueriesAgreeWithAScan = () =>
  fc.property(
    fc.array(
      fc.record({
        op: fc.constantFrom('spawn', 'spawnItem', 'move', 'destroy'),
        pick: fc.nat(),
        x: fc.integer({ min: 0, max: W - 1 }),
        y: fc.integer({ min: 0, max: H - 1 }),
        z: fc.integer({ min: 0, max: D - 1 }),
      }),
      { minLength: 1, maxLength: 80 },
    ),
    fc.integer({ min: 0, max: 20 }),
    (ops, r) => {
      const { map, entities, spatial } = world();
      const live: EntityId[] = [];
      for (const o of ops) {
        const tile = map.index(o.x, o.y, o.z);
        if (o.op === 'spawn' || o.op === 'spawnItem' || live.length === 0) {
          live.push(spawn(map, entities, spatial, tile, o.op === 'spawnItem' ? 'item' : 'creature'));
          continue;
        }
        const id = live[o.pick % live.length] as EntityId;
        const from = spatial.tileOf(id);
        if (o.op === 'move') {
          // Half the moves stay in the chunk they start in (on the map: the edge chunks are partial).
          const near = o.pick % 2 === 0
            ? map.index(Math.min(W - 1, map.xOf(from) - (map.xOf(from) % CHUNK_SIZE) + (o.x % CHUNK_SIZE)), Math.min(H - 1, map.yOf(from) - (map.yOf(from) % CHUNK_SIZE) + (o.y % CHUNK_SIZE)), map.zOf(from))
            : tile;
          // A move off the map is the generator's slip, not the index's: no creature makes one (T-1124).
          if (o.pick % 2 === 0) expect(map.validIndex(near) && map.chunkOf(near) === map.chunkOf(from)).toBe(true);
          entities.add<Position>(id, C.Position, map.unpack(near));
          spatial.move(id, from, near);
        } else {
          entities.destroy(id);
          spatial.remove(id, from);
          live.splice(live.indexOf(id), 1);
        }
      }
      const origin = map.index(20, 20, 2);
      const reader = spatial.reader();
      for (const kind of ['creature', 'item'] as const) {
        const brute = live
          .filter((id) => entities.kind(id) === kind && chebyshev(map, origin, spatial.tileOf(id)) <= r)
          .sort((a, b) => a - b);
        expect([...reader.inRadius(origin, r, kind)]).toEqual(brute);
        expect([...reader.inBox(map.index(0, 0, 0), map.index(W - 1, H - 1, D - 1), kind)])
          .toEqual(live.filter((id) => entities.kind(id) === kind).sort((a, b) => a - b));
      }
      return true;
    },
  );

describe('T-M0-09 spatial: buckets and queries', () => {
  it('T-M8-01 exact tiles and kind queries survive same-chunk moves, destruction and slot reuse', () => {
    const { map, entities, spatial } = world();
    const a = map.index(2, 2, 2);
    const b = map.index(3, 2, 2);
    const creature = spawn(map, entities, spatial, a);
    const item = spawn(map, entities, spatial, a, 'item');
    expect(spatial.inRadius(a, 1, undefined, 'creature')).toEqual([creature]);
    entities.add(creature, C.Position, map.unpack(b));
    spatial.move(creature, a, b);
    expect(spatial.at(a)).toEqual([item]);
    expect(spatial.at(b)).toEqual([creature]);
    entities.destroy(creature);
    spatial.remove(creature, b);
    const replacement = spawn(map, entities, spatial, b, 'item');
    expect(spatial.inRadius(a, 1, undefined, 'creature')).toEqual([]);
    expect(spatial.inRadius(a, 1, undefined, 'item')).toEqual([item, replacement].sort((x, y) => x - y));
    spatial.rebuild();
    expect(spatial.at(b)).toEqual([replacement]);
  });
  it('`at` lists exactly the entities on one tile, ascending', () => {
    const { map, entities, spatial } = world();
    const tile = map.index(5, 5, 2);
    const a = spawn(map, entities, spatial, tile);
    const b = spawn(map, entities, spatial, tile);
    spawn(map, entities, spatial, map.index(6, 5, 2));
    expect(spatial.at(tile)).toEqual([a, b].sort((x, y) => x - y));
    expect(spatial.at(map.index(7, 7, 2))).toEqual([]);
  });

  it('`move` keeps the buckets in step with the positions', () => {
    const { map, entities, spatial } = world();
    const from = map.index(1, 1, 0);
    const to = map.index(30, 30, 0);
    const id = spawn(map, entities, spatial, from);
    entities.add<Position>(id, C.Position, map.unpack(to));
    spatial.move(id, from, to);
    expect(spatial.at(from)).toEqual([]);
    expect(spatial.at(to)).toEqual([id]);
    expect(map.chunk(map.chunkOf(from))?.entities).toEqual([]);
    expect(map.chunk(map.chunkOf(to))?.entities).toEqual([id]);
  });

  it('`rebuild` reconstructs every bucket from the entity store', () => {
    const { map, entities, spatial } = world();
    const ids = [map.index(2, 2, 0), map.index(20, 20, 1), map.index(39, 39, 4)].map((t) =>
      spawn(map, entities, spatial, t),
    );
    for (let c = 0; c < map.chunkCount; c += 1) {
      const rec = map.chunk(c);
      if (rec !== undefined) rec.entities.length = 0;
    }
    spatial.rebuild();
    for (const id of ids) expect(spatial.at(spatial.tileOf(id))).toContain(id);
  });

  it('`nearest` picks the closest match and ignores the rest', () => {
    const { map, entities, spatial } = world();
    const origin = map.index(20, 20, 2);
    const near = spawn(map, entities, spatial, map.index(22, 20, 2));
    const far = spawn(map, entities, spatial, map.index(30, 20, 2));
    const item = spawn(map, entities, spatial, map.index(21, 20, 2), 'item');
    const creatures = (id: EntityId): boolean => entities.kind(id) === 'creature';
    expect(spatial.nearest(origin, creatures, 20)).toBe(near);
    expect(spatial.nearest(origin, (id) => id === far, 20)).toBe(far);
    expect(spatial.nearest(origin, (id) => id === item, 20)).toBe(item);
    expect(spatial.nearest(origin, creatures, 1)).toBe(NO_ENTITY);
  });

  it('the reader filters by entity kind', () => {
    const { map, entities, spatial } = world();
    const origin = map.index(10, 10, 1);
    const creature = spawn(map, entities, spatial, map.index(11, 10, 1));
    const item = spawn(map, entities, spatial, map.index(12, 10, 1), 'item');
    const reader = spatial.reader();
    expect(reader.inRadius(origin, 5, 'creature')).toEqual([creature]);
    expect(reader.inRadius(origin, 5, 'item')).toEqual([item]);
    expect(reader.inRadius(origin, 5)).toEqual([creature, item].sort((a, b) => a - b));
  });
});

describe('T-M0-09 spatial: inRadius and inBox against brute force', () => {
  it('agrees with a scan over every entity', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            x: fc.integer({ min: 0, max: W - 1 }),
            y: fc.integer({ min: 0, max: H - 1 }),
            z: fc.integer({ min: 0, max: D - 1 }),
          }),
          { minLength: 1, maxLength: 60 },
        ),
        fc.record({
          x: fc.integer({ min: 0, max: W - 1 }),
          y: fc.integer({ min: 0, max: H - 1 }),
          z: fc.integer({ min: 0, max: D - 1 }),
        }),
        fc.integer({ min: 0, max: 12 }),
        (places, centre, r) => {
          const { map, entities, spatial } = world();
          const ids: EntityId[] = [];
          for (const p of places) ids.push(spawn(map, entities, spatial, map.index(p.x, p.y, p.z)));
          const origin = map.index(centre.x, centre.y, centre.z);
          const brute = ids
            .filter((id) => chebyshev(map, origin, spatial.tileOf(id)) <= r)
            .sort((a, b) => a - b);
          expect([...spatial.inRadius(origin, r)]).toEqual(brute);

          const corner = map.index(
            Math.min(W - 1, centre.x + r),
            Math.min(H - 1, centre.y + r),
            Math.min(D - 1, centre.z + r),
          );
          const box = ids
            .filter((id) => {
              const t = spatial.tileOf(id);
              return (
                map.xOf(t) >= Math.min(centre.x, map.xOf(corner)) &&
                map.xOf(t) <= Math.max(centre.x, map.xOf(corner)) &&
                map.yOf(t) >= Math.min(centre.y, map.yOf(corner)) &&
                map.yOf(t) <= Math.max(centre.y, map.yOf(corner)) &&
                map.zOf(t) >= Math.min(centre.z, map.zOf(corner)) &&
                map.zOf(t) <= Math.max(centre.z, map.zOf(corner))
              );
            })
            .sort((a, b) => a - b);
          expect([...spatial.inBox(origin, corner)]).toEqual(box);
          return true;
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe('T-1103 spatial: box and radius queries allocate only their result', () => {
  /** Counts the iterators and `Set` insertions made while `run` runs. */
  function counting(run: () => void): { iterators: number; setAdds: number } {
    const arrayIter = Array.prototype[Symbol.iterator];
    const setIter = Set.prototype[Symbol.iterator];
    const setValues = Set.prototype.values;
    const setAdd = Set.prototype.add;
    const counts = { iterators: 0, setAdds: 0 };
    /* eslint-disable @typescript-eslint/no-explicit-any */
    (Array.prototype as any)[Symbol.iterator] = function (this: unknown[]) { counts.iterators += 1; return arrayIter.call(this); };
    (Set.prototype as any)[Symbol.iterator] = function (this: Set<unknown>) { counts.iterators += 1; return setIter.call(this); };
    (Set.prototype as any).values = function (this: Set<unknown>) { counts.iterators += 1; return setValues.call(this); };
    (Set.prototype as any).add = function (this: Set<unknown>, v: unknown) { counts.setAdds += 1; return setAdd.call(this, v); };
    try {
      run();
    } finally {
      (Array.prototype as any)[Symbol.iterator] = arrayIter;
      (Set.prototype as any)[Symbol.iterator] = setIter;
      (Set.prototype as any).values = setValues;
      (Set.prototype as any).add = setAdd;
    }
    /* eslint-enable @typescript-eslint/no-explicit-any */
    return counts;
  }

  it('inRadius, inBox and the reader make no iterator and fill no set', () => {
    const { map, entities, spatial } = world();
    for (let k = 0; k < 30; k += 1) spawn(map, entities, spatial, map.index((k * 7) % W, (k * 11) % H, k % D), k % 3 === 0 ? 'item' : 'creature');
    const origin = map.index(20, 20, 2);
    const reader = spatial.reader();
    let found = 0;
    const counts = counting(() => {
      found += spatial.inRadius(origin, 30).length;
      found += spatial.inBox(map.index(0, 0, 0), map.index(W - 1, H - 1, D - 1)).length;
      found += reader.inRadius(origin, 30, 'creature').length;
      found += reader.inBox(map.index(0, 0, 0), map.index(W - 1, H - 1, D - 1), 'item').length;
      found += reader.inRadiusWhere(origin, 30, () => true).length;
    });
    expect(found).toBe(30 + 30 + 20 + 10 + 30);
    expect(counts).toEqual({ iterators: 0, setAdds: 0 });
  });

  it('an entity left in two chunks is answered once', () => {
    const { map, entities, spatial } = world();
    const a = map.index(1, 1, 0);
    const b = map.index(30, 30, 0);
    const id = spawn(map, entities, spatial, a);
    spatial.insert(id, b);
    expect(map.chunkOf(a)).not.toBe(map.chunkOf(b));
    expect(spatial.inBox(a, b)).toEqual([id]);
    expect(spatial.inRadius(a, 40, undefined, 'creature')).toEqual([id]);
  });

  it('kind queries agree with a scan after moves within and across chunks, destruction and reuse', () => {
    fc.assert(kindQueriesAgreeWithAScan(), { numRuns: 60 });
  });

  it('T-1124 the counterexample of seed -961262025: a creature moved within its edge chunk stays found', () => {
    // CI run 48707257728 predated T-924's clamp, so its in-chunk move put the creature at y=40 on a 40-tile map.
    fc.assert(kindQueriesAgreeWithAScan(), {
      seed: -961262025,
      path: '29:4:3:3:7:11:11:11:11:12:13:13:14:14:13:13:14:14:6:8:8:8:8:8',
      endOnFailure: true,
    });
    const { map, entities, spatial } = world();
    const from = map.index(0, 32, 4);
    const first = spawn(map, entities, spatial, from);
    const to = map.index(0, H - 1, 4);
    expect(map.chunkOf(to)).toBe(map.chunkOf(from));
    entities.add<Position>(first, C.Position, map.unpack(to));
    spatial.move(first, from, to);
    const second = spawn(map, entities, spatial, map.index(0, 0, 0));
    const reader = spatial.reader();
    expect([...reader.inBox(map.index(0, 0, 0), map.index(W - 1, H - 1, D - 1), 'creature')]).toEqual([first, second]);
    expect([...reader.inRadius(to, 0, 'creature')]).toEqual([first]);
    expect(spatial.at(to)).toEqual([first]);
  });
});
