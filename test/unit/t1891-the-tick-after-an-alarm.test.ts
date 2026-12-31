/**
 * T-1891: on the tick after an alarm every civilian thinks anew. What one of them has looked at is not looked at again for
 * the next, and whatever could change the answer ends it: here each such thing, for each answer that is kept, is changed and
 * the answer held against a whole look.
 */
import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { TileGraph } from '@core/pathfinding';
import type { EntityId, TileIndex } from '@core/types';
import { retreatTile } from '@systems/defense/retreat';
import { CIVILIAN_FLEE_NODE_LIMIT } from '@systems/dwarves/constants';
import type { DwarvesSystem } from '@systems/dwarves';
import { WayRoundFoe } from '@systems/dwarves/foe-ground';
import { isShelterBarrier, shelterArea } from '@systems/dwarves/shelter';
import { ItemSearch } from '@systems/items';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;
interface ItemsWithin { tileOf(id: EntityId): TileIndex; forEachWithin(types: readonly number[], area: ReadonlySet<TileIndex>, visit: (id: EntityId) => boolean): void }
const FORTRESS = { faction: 'fortress' } as const;
const flat = (seed: string): TestWorld => new TestWorld({ seed: `t1891-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

/** Two rooms, 9 by 7 and 9 by 7, with a gap of one tile between them at `gap`. */
function rooms(seed: string): { w: TestWorld; gap: TileIndex; west: TileIndex; east: TileIndex; at: (x: number, y: number) => TileIndex } {
  const w = flat(seed);
  const at = (x: number, y: number): TileIndex => w.index(x, y, Z);
  w.digRoom(20, 20, Z, 9, 7);
  w.digRoom(30, 20, Z, 9, 7);
  w.digRoom(29, 23, Z, 1, 1);
  for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 39; x += 1) w.discover(at(x, y));
  w.step(1);
  return { w, gap: at(29, 23), west: at(22, 23), east: at(36, 23), at };
}

/** What shuts the gap to the fortress's walkers, and what opens it again: all that a walker's steps are read from. */
type Shut = (w: TestWorld, gap: TileIndex) => () => void;
const terrain = (w: TestWorld): TerrainSystem['core'] => (w.game.world.scheduler.byId('03') as TerrainSystem).core;
const mode = (w: TestWorld, id: EntityId, to: string): void => { expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: to }).ok).toBe(true); };
const SHUTS: Readonly<Record<string, Shut>> = {
  'a wall': (w, gap) => { w.carve(gap, TileKind.Wall); return () => { w.carve(gap, TileKind.Floor); }; },
  'the lock of a door': (w, gap) => { const door = w.build('door', gap, 'oak'); mode(w, door, 'locked'); return () => { mode(w, door, 'open'); }; },
  'a building': (w, gap) => { w.setBuildingBlock(gap, true); return () => { w.setBuildingBlock(gap, false); }; },
  'a forbidden tile': (w, gap) => { terrain(w).setForbidden(gap, true); return () => { terrain(w).setForbidden(gap, false); }; },
  'a fire': (w, gap) => {
    const { fire } = w.materials as unknown as { fire: { ignite(i: TileIndex, ctx: unknown): void; extinguish(i: TileIndex, ash: boolean, ctx: unknown): void } };
    const ctx = { terrain: w.game.world.services.terrain, tick: w.tick };
    fire.ignite(gap, ctx);
    return () => { fire.extinguish(gap, false, ctx); };
  },
  'deep water': (w, gap) => { w.setFluid(gap, 6); return () => { w.setFluid(gap, 1); }; },
  'the fuse of a charge': (w, gap) => {
    terrain(w).layCharge({ tile: w.index(29, 22, Z), kegs: 1, byId: 0, material: w.game.registry.table('materials').index('blasting_powder'), litAt: -1 });
    expect(terrain(w).closedZoneAt(gap)).toBeGreaterThan(0);
    return () => { terrain(w).removeCharge(w.index(29, 22, Z)); };
  },
};

/** Every tile a walker comes to from `from` by legal steps, not over `not`. */
function flood(w: TestWorld, from: TileIndex, not: (t: TileIndex) => boolean, mover: { faction?: string } = FORTRESS): Set<TileIndex> {
  const seen = new Set<TileIndex>([from]);
  for (const t of seen) for (const [to] of w.readers.pathing.edges(t, 'walker', mover)) if (!not(to)) seen.add(to);
  return seen;
}

describe('T-1891 a step can be taken back', () => {
  it('between two tiles that may be stood on, by stairs, ramps, corners and hatches too', () => {
    const [W, H, D] = [9, 9, 3];
    const kinds = [TileKind.Floor, TileKind.Floor, TileKind.Floor, TileKind.Wall, TileKind.Open, TileKind.Ramp, TileKind.StairsUp, TileKind.StairsDown, TileKind.StairsUpDown, TileKind.Boulder, TileKind.Fortification];
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 99 }), { minLength: W * H * D, maxLength: W * H * D }), (dice) => {
      const map = new Map3D(W, H, D);
      const [hatches, shut] = [new Set<TileIndex>(), new Set<TileIndex>()];
      dice.forEach((n, i) => {
        map.setKind(i, kinds[n % kinds.length] as TileKind, 1);
        if (n % 13 === 0) hatches.add(i);
        if (n % 17 === 0) shut.add(i);
      });
      const graph = new TileGraph(map, { lockedHatchAt: (i) => hatches.has(i), blocksMovementAt: (i) => shut.has(i) });
      for (let a = 0; a < map.tileCount; a += 1) {
        if (!graph.passable(a, 'walker', FORTRESS)) continue;
        for (const [b] of graph.edges(a, 'walker', FORTRESS)) expect(graph.hasEdge(b, a, 'walker', FORTRESS), `${a} to ${b}`).toBe(true);
      }
    }), { numRuns: 60, seed: 1891 });
  });
});

describe('T-1891 the way round the foe to the one place there is', () => {
  const view = (w: TestWorld): never => ({ world: w.game.world, readers: w.readers }) as never;
  /** Every step asked for while `look` runs. */
  const asked = (w: TestWorld, look: () => void): number => {
    const steps = vi.spyOn(w.pathing.graph, 'forEachEdgeMemo');
    look();
    const n = steps.mock.calls.length;
    steps.mockRestore();
    return n;
  };

  it('a place that the foe shuts in is found to be so from its own side, and by no step for the next who asks', () => {
    const w = flat('shut');
    const z = FLAT_TEST_SURFACE_Z;
    const ids = Array.from({ length: 5 }, (_, k) => w.spawnDwarf({ at: w.index(4 + 9 * k, 10 + 7 * k, z) }));
    const from = ids.map((id) => w.movement.tileOf(id));
    const foe = new Set<TileIndex>();
    for (let y = 60; y <= 68; y += 1) for (let x = 60; x <= 68; x += 1) if (Math.max(Math.abs(x - 64), Math.abs(y - 64)) === 4) foe.add(w.index(x, y, z));
    const place = w.index(64, 64, z);
    expect(flood(w, from[0]!, (t) => foe.has(t)).size).toBeGreaterThan(8000);
    const answers: number[] = [];
    expect(asked(w, () => { answers.push(new WayRoundFoe(view(w), ids[0]!, from[0]!, foe).nearest([place])); })).toBeLessThan(200);
    expect(asked(w, () => { for (let k = 1; k < 5; k += 1) answers.push(new WayRoundFoe(view(w), ids[k]!, from[k]!, foe).nearest([place])); })).toBe(0);
    expect(answers).toEqual([-1, -1, -1, -1, -1]);
    // One shut in with it has a way.
    const inside = w.spawnDwarf({ at: w.index(62, 63, z) });
    expect(new WayRoundFoe(view(w), inside, w.index(62, 63, z), foe).nearest([place])).toBe(0);
  });

  it.each(Object.entries(SHUTS))('%s in the gap ends what was found, and so does its going', (_, shut) => {
    const { w, gap, west, east, at } = rooms('way');
    const id = w.spawnDwarf({ at: west });
    const foe = new Set([at(24, 26)]);
    const leads = (a: TileIndex, b: TileIndex): boolean => new WayRoundFoe(view(w), id, a, foe).nearest([b]) >= 0;
    const both = (open: boolean): void => {
      // Asked in both directions, twice: found, then kept.
      for (let n = 0; n < 2; n += 1) for (const [a, b] of [[west, east], [east, west], [at(20, 20), at(38, 26)]] as const) {
        expect(leads(a, b)).toBe(open);
        expect(flood(w, a, (t) => foe.has(t)).has(b)).toBe(open);
      }
    };
    both(true);
    const open = shut(w, gap);
    both(false);
    open();
    both(true);
  });

  it('leads one off a tile that shuts behind him, though no way leads back to it', () => {
    const { w, gap, east, at } = rooms('behind');
    const west = at(26, 23);
    // The smaller room is walked through before the larger, so that what was come to in it is kept.
    for (let y = 20; y <= 26; y += 1) for (let x = 20; x <= 23; x += 1) w.carve(at(x, y), TileKind.Wall);
    const [there, id] = [w.spawnDwarf({ at: west }), w.spawnDwarf({ at: gap })];
    terrain(w).setForbidden(gap, true);
    w.game.pathing.onTickEnd();
    const foe = new Set<TileIndex>();
    expect(new WayRoundFoe(view(w), there, west, foe).nearest([east])).toBe(-1);
    for (const to of [at(25, 21), at(37, 21)]) expect(new WayRoundFoe(view(w), id, gap, foe).nearest([to])).toBe(0);
    expect(new WayRoundFoe(view(w), there, west, foe).nearest([at(37, 21)])).toBe(-1);
    expect(new WayRoundFoe(view(w), there, west, foe).nearest([gap])).toBe(-1);
  });

  it('several who look over the same ground ask once whether each tile of it may be stood on', () => {
    const { w, west, at } = rooms('ground');
    const ids = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: at(20, 20 + k) }));
    const foe = new Set<TileIndex>();
    const passable = vi.spyOn(w.pathing.graph, 'passable');
    // Each to a place of its own, so that none is served by the way another found.
    const cost = ids.map((id, k) => { passable.mockClear(); expect(new WayRoundFoe(view(w), id, at(20, 20 + k), foe).nearest([at(38, 20 + k)])).toBe(0); return passable.mock.calls.length; });
    expect(cost.slice(3).every((n) => n < cost[0]! / 2), cost.join()).toBe(true);
    passable.mockRestore();
    expect(new WayRoundFoe(view(w), ids[0]!, west, foe).nearest([at(38, 26), at(28, 20)])).toBe(1);
  });

  it('is found anew for other ground of the foe, and for a walker with other rights', () => {
    const { w, gap, west, east } = rooms('rights');
    const id = w.spawnDwarf({ at: west });
    const wild = w.spawnCreature('goat', west, 'wild');
    const foe = new Set<TileIndex>();
    const leads = (who: EntityId, ground: ReadonlySet<TileIndex>): boolean => new WayRoundFoe(view(w), who, west, ground).nearest([east]) >= 0;
    expect([leads(id, foe), leads(wild, foe)]).toEqual([true, true]);
    expect(leads(id, new Set([gap]))).toBe(false);
    terrain(w).setForbidden(gap, true);
    expect([leads(id, foe), leads(wild, foe)]).toEqual([false, true]);
  });

  it('is what a whole walk finds, whoever asks first and wherever he stands', () => {
    const { w, at } = rooms('any');
    const id = w.spawnDwarf({ at: at(22, 23) });
    const rock = w.game.registry.table('materials').index('granite');
    const tiles: TileIndex[] = [];
    for (let y = 20; y <= 26; y += 1) for (let x = 20; x <= 38; x += 1) tiles.push(at(x, y));
    const some = (max: number): fc.Arbitrary<number[]> => fc.array(fc.integer({ min: 0, max: tiles.length - 1 }), { maxLength: max });
    fc.assert(fc.property(some(60), some(25), some(12), fc.array(fc.tuple(fc.nat(tiles.length - 1), fc.nat(tiles.length - 1)), { minLength: 20, maxLength: 20 }), (walls, held, closed, pairs) => {
      for (const t of tiles) { w.map.setKind(t, TileKind.Floor, rock); terrain(w).setForbidden(t, false); }
      for (const k of walls) w.map.setKind(tiles[k]!, TileKind.Wall, rock);
      // A forbidden tile may be stood on already: one walks off it and not back.
      for (const k of closed) terrain(w).setForbidden(tiles[k]!, true);
      w.game.pathing.onTickEnd();
      const foe = new Set(held.map((k) => tiles[k]!));
      for (const [k, [a, b]] of pairs.entries()) {
        // Most ask for one of three places, as a thirsty hall does.
        const [from, to] = [tiles[a]!, tiles[k % 4 === 0 ? b : pairs[k % 4]![1]]!];
        if (w.readers.pathing.labelOf(from, 'walker') === 0) continue;
        expect(new WayRoundFoe(view(w), id, from, foe).nearest([to]) >= 0, `${from} to ${to}`).toBe(flood(w, from, (t) => foe.has(t)).has(to));
      }
    }), { numRuns: 80, seed: 1891 });
  });
});

describe('T-1891 what lies in the barrels of a shelter', () => {
  it('is read by where each barrel stands, once for all who ask, and again when anything is moved, taken or built', () => {
    const { w, at } = rooms('barrels');
    const barrels = Array.from({ length: 12 }, (_, k) => w.spawnItem('barrel', 'oak', at(30 + (k % 8), 24 + Math.floor(k / 8))));
    const ales = barrels.map((b) => w.spawnItem('drink', 'ale', { containerId: b }));
    const search = (w.game.world.scheduler.byId('13') as unknown as { search: ItemSearch }).search;
    const tileOf = vi.spyOn(w.items as unknown as { tileOf(id: EntityId): TileIndex }, 'tileOf');
    const [west, east, corner] = [new Set<TileIndex>(), new Set<TileIndex>(), new Set([at(20, 20)])];
    for (let y = 20; y <= 26; y += 1) for (let x = 0; x < 9; x += 1) { west.add(at(20 + x, y)); east.add(at(30 + x, y)); }
    const from = at(22, 23);
    const inIt = (area: ReadonlySet<TileIndex>, reservable = true): boolean => {
      const found = search.foundWithin({ drinkable: true }, 1, false, from, area, 'walker', { reservable });
      expect(found).toBe(search.findItems({ drinkable: true }, 1, from, 'walker', { reservable, allowedTile: (t) => area.has(t) }).length > 0);
      return found;
    };
    expect([inIt(west), inIt(east)]).toEqual([false, true]);
    tileOf.mockClear();
    const has = vi.spyOn(west, 'has');
    for (let n = 0; n < 10; n += 1) expect(search.foundWithin({ drinkable: true }, 1, false, from, west)).toBe(false);
    expect(tileOf, 'ten who ask in one tick').not.toHaveBeenCalled();
    expect(has).not.toHaveBeenCalled();
    has.mockRestore();
    // Nor when one of the others is reserved: that moves nothing.
    w.items.reserve(ales[5]!, 1);
    tileOf.mockClear();
    expect(search.foundWithin({ drinkable: true }, 1, false, from, west)).toBe(false);
    expect(tileOf).not.toHaveBeenCalled();
    w.items.release(ales[5]!);
    // A barrel is set down elsewhere, with what is in it.
    w.items.dropAt(barrels[0]!, at(23, 25));
    expect(inIt(west)).toBe(true);
    // It is taken up, and walked about with: it is where its carrier is.
    const porter = w.spawnDwarf({ at: at(20, 20) });
    w.items.attachToCarrier(barrels[0]!, porter);
    expect(inIt(west)).toBe(search.findItems({ drinkable: true }, 1, from, 'walker', { reservable: true, allowedTile: (t) => west.has(t) }).length > 0);
    w.items.dropAt(barrels[0]!, at(20, 20));
    expect(inIt(corner)).toBe(true);
    w.items.dropAt(barrels[0]!, at(23, 25));
    expect([inIt(corner), inIt(west)]).toEqual([false, true]);
    // What was in it is drunk, reserved or forbidden.
    w.items.reserve(ales[0]!, porter);
    expect([inIt(west), inIt(west, false)]).toEqual([false, true]);
    w.items.release(ales[0]!);
    expect(inIt(west)).toBe(true);
    const it0 = w.game.world.entities.get(ales[0]!, C.Item)!;
    w.game.world.entities.add(ales[0]!, C.Item, { ...it0, flags: it0.flags | ItemFlag.Forbidden });
    expect(inIt(west)).toBe(false);
    w.game.world.entities.add(ales[0]!, C.Item, { ...it0, flags: it0.flags & ~ItemFlag.Forbidden });
    expect(inIt(west)).toBe(true);
    w.items.destroy(ales[0]!, 'test');
    expect(inIt(west)).toBe(false);
    // Another barrel comes to be filled there.
    w.items.dropAt(barrels[0]!, at(24, 25));
    w.items.putIn(ales[1]!, barrels[0]!);
    expect(inIt(west)).toBe(true);
    // Its tile is shut to walkers, and opened: that is asked of each thing every time.
    for (const what of ['a wall', 'a building', 'a forbidden tile', 'a fire', 'deep water']) {
      const open = SHUTS[what]!(w, at(24, 25));
      w.game.pathing.onTickEnd();
      inIt(west);
      open();
      w.game.pathing.onTickEnd();
      inIt(west);
    }
    tileOf.mockRestore();
  });

  it('is what a look at every item finds, whatever was done with them before', () => {
    const { w, at } = rooms('moves');
    const e = w.game.world.entities;
    const area = new Set<TileIndex>();
    for (let y = 20; y <= 26; y += 1) for (let x = 20; x <= 28; x += 1) area.add(at(x, y));
    const types = [w.game.registry.table('items').index('drink'), w.game.registry.table('items').index('barrel')];
    const core = w.items as unknown as ItemsWithin;
    const spot = (n: number): TileIndex => at(n % 2 === 0 ? 20 + (n % 9) : 30 + (n % 9), 20 + (n % 7));
    const porters = Array.from({ length: 3 }, (_, k) => w.spawnDwarf({ at: at(21 + k, 21) }));
    const barrels = Array.from({ length: 6 }, (_, k) => w.spawnItem('barrel', 'oak', spot(k)));
    const drinks = barrels.map((b) => w.spawnItem('drink', 'ale', { containerId: b }, 5));
    const chest = w.build('chest', at(24, 24), 'oak');
    const inChest = e.get(chest, C.Building)!.itemId;
    // What lies in a chest lies where the chest is built.
    expect(w.items.putIn(drinks[0]!, inChest)).toBe(true);
    const lies = (): boolean => { let is = false; core.forEachWithin(types, area, (id) => { is ||= id === drinks[0]; return true; }); return is; };
    const built = e.get(chest, C.Building)!;
    expect(lies()).toBe(true);
    e.add(chest, C.Building, { ...built, origin: at(35, 24) });
    expect(lies()).toBe(false);
    e.add(chest, C.Building, built);
    expect(lies()).toBe(true);
    const does: readonly ((a: number, b: number) => void)[] = [
      (a, b) => { w.items.dropAt(a % 2 === 0 ? pick(barrels, a) : pick(drinks, a), spot(b)); },
      (a, b) => { w.items.putIn(pick(drinks, a), pick(barrels, b)); },
      (a) => { w.items.putIn(pick(drinks, a), inChest); },
      (a) => { w.items.takeOut(pick(drinks, a)); },
      (a, b) => { w.items.attachToCarrier(a % 2 === 0 ? pick(barrels, a) : pick(drinks, a), pick(porters, b)); },
      (a, b) => { w.movement.teleport(pick(porters, a), spot(b)); },
      (a) => { if (drinks.length > 2) w.items.destroy(drinks.splice(a % drinks.length, 1)[0]!, 'test'); },
      (_, b) => { drinks.push(w.spawnItem('drink', 'ale', b % 2 === 0 ? spot(b) : { containerId: pick(barrels, b) }, 3)); },
      (a) => { const id = w.items.split(pick(drinks, a), 1); if (id !== 0 && !drinks.includes(id)) drinks.push(id); },
      (a) => { w.items.reserve(pick(drinks, a), 1); },
    ];
    function pick(of: readonly EntityId[], n: number): EntityId { return of[n % of.length]!; }
    let some = 0;
    fc.assert(fc.property(fc.array(fc.tuple(fc.nat(does.length - 1), fc.nat(999), fc.nat(999)), { minLength: 30, maxLength: 30 }), (acts) => {
      for (const [what, a, b] of acts) {
        does[what]!(a, b);
        const found: EntityId[] = [];
        core.forEachWithin(types, area, (id) => { found.push(id); return true; });
        const looked = e.with(C.Item).filter((id) => { const it = e.get(id, C.Item)!; return types.includes(it.type) && (e.has(id, C.Position) || it.containerId !== 0) && area.has(core.tileOf(id)); });
        expect(found.slice().sort((x, y) => x - y), `after ${what} ${a} ${b}`).toEqual(looked.slice().sort((x, y) => x - y));
        some += looked.length;
      }
    }), { numRuns: 60, seed: 1891 });
    expect(some).toBeGreaterThan(1000);
  });
});

describe('T-1891 a room that several shelter in', () => {
  /** The area as each shelter's own look would have it. */
  function alone(w: TestWorld, shelter: TileIndex): Set<TileIndex> {
    const buildings = w.readers.of<Parameters<typeof isShelterBarrier>[0] & object>('14');
    return flood(w, shelter, (t) => w.map.hasFlag(t, TileFlag.Outdoor) || isShelterBarrier(buildings, t), {});
  }
  const same = (w: TestWorld, shelters: readonly TileIndex[]): void => {
    for (const s of shelters) expect(new Set(shelterArea(w.map, w.readers, s).tiles)).toEqual(alone(w, s));
  };

  it('is walked through once for all of them', () => {
    const { w, at } = rooms('room');
    const edges = vi.spyOn(w.pathing.graph, 'forEachEdgeMemo');
    const first = shelterArea(w.map, w.readers, at(20, 20));
    const walked = edges.mock.calls.length;
    expect(walked).toBeGreaterThan(100);
    for (let x = 20; x <= 28; x += 1) expect(shelterArea(w.map, w.readers, at(x, 25))).toBe(first);
    expect(edges.mock.calls.length).toBe(walked);
    edges.mockRestore();
  });

  it.each(Object.entries(SHUTS))('is walked through again for %s in its gap, and when that is gone', (_, shut) => {
    const { w, gap, west, east, at } = rooms('area');
    const shelters = [west, east, at(20, 20), gap];
    same(w, shelters);
    const open = shut(w, gap);
    same(w, shelters);
    open();
    same(w, shelters);
  });

  it('and for a door that stands open, and for the sky over a part of it', () => {
    const { w, gap, west, east, at } = rooms('door');
    const shelters = [west, gap, east, at(38, 26)];
    same(w, shelters);
    w.build('door', gap, 'oak');
    same(w, shelters);
    expect(shelterArea(w.map, w.readers, west).tiles!.has(east)).toBe(false);
    for (let y = 20; y <= 26; y += 1) w.game.world.services.terrain.setFlag(at(33, y), TileFlag.Outdoor, true);
    // One who shelters under the sky, or in the doorway, has an area of his own.
    same(w, [...shelters, at(33, 22), at(31, 22), at(33, 23)]);
  });

  it('is not one area where it is larger than a shelter may be', () => {
    const w = flat('large');
    w.digRoom(20, 20, Z, 24, 20);
    w.step(1);
    const first = shelterArea(w.map, w.readers, w.index(21, 21, Z));
    expect(first.tiles!.size).toBeGreaterThanOrEqual(CIVILIAN_FLEE_NODE_LIMIT);
    // One who shelters at its edge is sheltered by what lies beyond it too.
    const edge = Array.from(first.tiles!).find((t) => w.map.neighbors(t).some((n) => w.map.zOf(n) === Z && w.map.kindAt(n) === TileKind.Floor && !first.tiles!.has(n)))!;
    const beyond = w.map.neighbors(edge).find((n) => w.map.kindAt(n) === TileKind.Floor && !first.tiles!.has(n))!;
    expect(shelterArea(w.map, w.readers, edge).tiles!.has(beyond)).toBe(true);
  });
});

describe('T-1891 water in a shelter', () => {
  it('is looked for in the shelter, not over the map', () => {
    const { w, west, at } = rooms('water');
    const id = w.spawnDwarf({ at: west });
    w.setNeed(id, 'thirst', 60);
    const { activities } = w.game.world.scheduler.byId('10') as DwarvesSystem;
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): never }).tickContext(w.game.world.scheduler.byId('10'));
    const [inside, chunks] = [shelterArea(w.map, w.readers, west), vi.spyOn(w.readers.pathing, 'chunkReaches')];
    const goes = (): TileIndex => {
      activities.cancel(ctx, id);
      activities.retryUntil.clear();
      const brain = { ...w.game.world.entities.get(id, C.Brain)! };
      return activities.start(ctx, id, 'thirst', brain, -1, [id], inside) ? brain.targetTile : -1;
    };
    w.setFluid(at(24, 21), 2);
    expect(w.map.fluidLevelAt(at(24, 21))).toBe(2);
    expect(goes()).toBe(at(23, 22));
    w.setFluid(at(24, 21), 0);
    expect(goes()).toBe(-1);
    expect(chunks, 'what the search over the map asks first').not.toHaveBeenCalled();
    chunks.mockRestore();
  });
});

describe('T-1891 the places in the hearth hall', () => {
  it('are looked at once for all who find it full, and again when somebody comes, goes, dies or the hall is another', () => {
    const { w, at } = rooms('hall');
    w.build('hearth', at(21, 23), 'granite');
    w.step(1);
    const hallNow = (): TileIndex[] => w.readers.of<{ hearthHallTiles(): TileIndex[] }>('14').hearthHallTiles();
    const hall = hallNow();
    const free = hall.filter((t) => w.readers.pathing.passable(t, 'walker'));
    const inHall = free.map((t) => w.spawnDwarf({ at: t }));
    const outside = [at(26, 26), at(27, 26), at(28, 26)].map((t) => w.spawnDwarf({ at: t }));
    const ctx = { world: w.game.world, readers: w.readers } as never;
    /** The nearest tile of the hall that no other creature holds, by a look at each. */
    const looked = (id: EntityId): TileIndex => {
      const from = w.movement.tileOf(id);
      const far = (t: TileIndex): number => Math.max(Math.abs(w.map.xOf(t) - w.map.xOf(from)), Math.abs(w.map.yOf(t) - w.map.yOf(from)));
      const holds = (t: TileIndex): boolean => w.readers.spatial.at(t).some((x) => x !== id && w.game.world.entities.has(x, C.Creature) && w.game.world.entities.get(x, C.Creature)?.bodiless !== true);
      return hallNow().filter((t) => w.readers.pathing.passable(t, 'walker') && !holds(t)).sort((a, b) => far(a) - far(b) || a - b)[0] ?? -1;
    };
    const all = (): void => { for (const id of [...inHall, ...outside]) if (w.game.world.entities.alive(id)) { const t = looked(id); if (t >= 0) expect(retreatTile(ctx, id)).toBe(t); } };
    all();
    const looks = vi.spyOn(w.readers.spatial, 'eachAt');
    for (const id of outside) retreatTile(ctx, id);
    expect(looks, 'nobody has moved').not.toHaveBeenCalled();
    looks.mockRestore();
    // One is found to have no body: it holds no place. Then it has one again.
    const e = w.game.world.entities;
    const body = e.get(inHall[4]!, C.Creature)!;
    for (const bodiless of [true, false]) {
      e.add(inHall[4]!, C.Creature, bodiless ? { ...body, bodiless } : body);
      all();
      if (bodiless) expect(outside.map((id) => retreatTile(ctx, id))).toEqual([free[4], free[4], free[4]]);
    }
    // One goes, another comes, two stand together.
    w.movement.teleport(inHall[0]!, at(27, 21));
    all();
    expect(hall).toContain(retreatTile(ctx, outside[0]!));
    w.movement.teleport(outside[0]!, free[0]!);
    all();
    w.movement.teleport(inHall[1]!, free[2]!);
    all();
    // One is gone for good.
    e.destroy(inHall[3]!);
    all();
    // A free tile of it is shut.
    w.carve(free[1]!, TileKind.Wall);
    all();
    // The hall is another, and nobody has moved since.
    const gone = retreatTile(ctx, outside[1]!);
    expect(hallNow()).toContain(gone);
    const less = hall.filter((t) => t !== gone);
    vi.spyOn(w.readers.of<{ hearthHallTiles(): TileIndex[] }>('14'), 'hearthHallTiles').mockImplementation(() => less);
    expect(hallNow()).toEqual(less);
    expect(retreatTile(ctx, outside[1]!)).not.toBe(gone);
    all();
  });
});
