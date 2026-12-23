/**
 * Flying creatures (`22` § Flight, `08` § Fliers, `16` § Ranged resolution's sky shots): a flier
 * crosses a chasm a walker cannot and not a roof; a cave bat roosts and startles; a crag eagle swoops
 * at a dwarf in the open, and an archer shoots up at it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { PathingCore } from '@core/pathfinding';
import type { TileIndex } from '@core/types';
import { roostColony } from '@systems/animals/fliers';
import { TestWorld } from '../../scenarios/test-world';
import { fillRect, solidMap } from '../path-fixtures';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;
const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function search(core: PathingCore, from: TileIndex, to: TileIndex, cls: 'walker' | 'flier') {
  const id = core.pathfinder.requestPath(1, from, to, cls, 'job');
  for (let k = 0; k < 20; k += 1) core.pathfinder.tick();
  return core.pathfinder.pathResult(id);
}

describe('22 § Flight: the flier class', () => {
  it('a flier crosses a chasm a walker cannot, and stays out of rock', () => {
    // Two ledges at z 1 with a chasm between them; open air at z 2, rock above.
    const map = solidMap(12, 3, 4);
    fillRect(map, 0, 0, 2, 2, 1, TileKind.Floor);
    fillRect(map, 9, 0, 11, 2, 1, TileKind.Floor);
    fillRect(map, 3, 0, 8, 2, 1, TileKind.Open);
    fillRect(map, 3, 0, 8, 2, 0, TileKind.Open);
    fillRect(map, 0, 0, 11, 2, 2, TileKind.Open);
    const core = new PathingCore(map);
    const from = map.index(0, 1, 1);
    const to = map.index(11, 1, 1);
    expect(search(core, from, to, 'walker')).toEqual({ state: 'failed', reason: 'unreachable' });
    const flight = search(core, from, to, 'flier');
    expect(flight.state).toBe('ready');
    const path = flight.state === 'ready' ? flight.path : [];
    expect(path.at(-1)).toBe(to);
    for (const i of path) expect(map.kindAt(i) === TileKind.Wall).toBe(false);
    expect(core.graph.passable(map.index(5, 1, 3), 'flier')).toBe(false);
  });

  it('a roof and walls keep a flier out of a hall', () => {
    // A yard open to the sky (z 1, air at z 2 and 3), and a hall walled round and roofed at z 2.
    const map = solidMap(14, 7, 4);
    fillRect(map, 0, 0, 13, 6, 0, TileKind.Wall);
    fillRect(map, 0, 0, 13, 6, 1, TileKind.Floor);
    fillRect(map, 0, 0, 13, 6, 2, TileKind.Open);
    fillRect(map, 0, 0, 13, 6, 3, TileKind.Open);
    fillRect(map, 7, 0, 13, 6, 1, TileKind.Wall);
    fillRect(map, 8, 1, 12, 5, 1, TileKind.Floor);
    fillRect(map, 7, 0, 13, 6, 2, TileKind.Floor);
    const core = new PathingCore(map);
    const yard = map.index(2, 3, 2);
    const hall = map.index(10, 3, 1);
    expect(search(core, yard, hall, 'flier').state).toBe('failed');
    // Over the hall's roof it flies freely.
    expect(search(core, yard, map.index(10, 3, 3), 'flier').state).toBe('ready');
  });
});

describe('08 § Fliers: cave bats', () => {
  it('a roost colony hangs under its ceiling and a bat home by day sleeps at its roost; a dwarf startles it', () => {
    const w = arena('fliers-roost');
    const granite = registry.table('materials').index('granite');
    w.carve(w.index(20, 20, Z + 2), TileKind.Wall, granite);
    const drop = w.index(20, 20, Z);
    const hang = w.index(20, 20, Z + 1);
    const animals = w.animals as unknown as { brain: Parameters<typeof roostColony>[0] };
    const ctx = { tick: w.tick, emit: () => undefined } as unknown as Parameters<typeof roostColony>[1];
    const spawned: number[] = [];
    const groups = roostColony(animals.brain, ctx, 0, drop, 1, 0, (species, at) => {
      const id = w.spawnCreature(registry.table('creatures').idOf(species), at, 'wild');
      spawned.push(id);
      return id;
    });
    expect(groups.length).toBeGreaterThan(0);
    for (const id of spawned) expect(w.game.world.entities.get(id, C.Wild)?.roost).toBe(hang);

    // A bat out flitting by day goes home and sleeps, hanging in the air under the ceiling.
    w.until((t) => t.readers.calendar.isDaylight, 2000);
    const bat = w.spawnCreature('cave_bat', w.index(26, 20, Z + 1), 'wild');
    const wild = w.game.world.entities.get(bat, C.Wild)!;
    w.game.world.entities.add(bat, C.Wild, { ...wild, roost: hang, state: 'idle', stateUntil: 0 });
    w.until((t) => t.game.world.entities.get(bat, C.Wild)?.state === 'sleep', 600);
    expect(w.movement.tileOf(bat)).toBe(hang);
    expect(w.game.world.entities.get(bat, C.Wild)?.state).toBe('sleep');

    // A dwarf walking under the roost flushes it.
    w.spawnDwarf({ at: w.index(22, 20, Z) });
    w.step(12);
    expect(w.game.world.entities.get(bat, C.Wild)?.state).toBe('flee');
    expect(w.events('CreatureFled').some((e) => e['id'] === bat)).toBe(true);
  });
});

describe('08 § Fliers: on the wing (the 2026-12-22 features check)', () => {
  // A flier's flit, circle and flight from a fright are walks it must keep asking for: once asked, a
  // walk is followed only while its brain asks for it again (the ground brain's wander does).
  it('a cave bat flits about its roost by night, and an eagle circles by day', () => {
    const w = arena('fliers-on-the-wing');
    w.until((t) => !t.readers.calendar.isDaylight, 3000);
    const hang = w.index(20, 20, Z + 1);
    const bat = w.spawnCreature('cave_bat', hang, 'wild');
    w.game.world.entities.add(bat, C.Wild, { ...w.game.world.entities.get(bat, C.Wild)!, roost: hang, state: 'idle', stateUntil: 0 });
    const flown = new Set<TileIndex>();
    for (let k = 0; k < 400; k += 1) {
      w.step(1);
      flown.add(w.movement.tileOf(bat));
    }
    expect(flown.size).toBeGreaterThan(10);
    for (const t of flown) expect(Math.max(Math.abs(w.map.xOf(t) - 20), Math.abs(w.map.yOf(t) - 20))).toBeLessThanOrEqual(8);

    w.until((t) => t.readers.calendar.isDaylight, 3000);
    const eagle = w.spawnCreature('crag_eagle', w.index(30, 30, Z + 2), 'wild');
    const circled = new Set<TileIndex>();
    for (let k = 0; k < 400; k += 1) {
      w.step(1);
      circled.add(w.movement.tileOf(eagle));
    }
    expect(circled.size).toBeGreaterThan(10);
  });
});

describe('08 § Fliers: the crag eagle', () => {
  it('swoops at a dwarf in the open, and an archer on duty shoots up at it', () => {
    const w = arena('fliers-eagle');
    w.until((t) => t.readers.calendar.isDaylight, 2000);
    const start = w.index(20, 20, Z);
    const archer = w.spawnDwarf({ at: start, ageYears: 30 });
    w.spawnItem('crossbow', 'iron', start);
    w.spawnItem('quiver', 'leather', start);
    w.spawnItem('bolt', 'iron', start, 20);
    const cmd = w.game.world.applyCommand.bind(w.game.world);
    expect(cmd({ type: 'CreateSquad', name: 'Archers' })).toEqual({ ok: true });
    const squadId = w.game.world.entities.with(C.Squad)[0]!;
    expect(cmd({ type: 'SetSquadEquipment', squadId, equipment: { ranged: true } })).toEqual({ ok: true });
    expect(cmd({ type: 'SetSquadMembers', squadId, members: [archer] })).toEqual({ ok: true });
    expect(cmd({ type: 'SetSquadMode', squadId, mode: 'active' })).toEqual({ ok: true });

    const eagle = w.spawnCreature('crag_eagle', w.index(25, 20, Z + 2), 'wild');
    const wild = w.game.world.entities.get(eagle, C.Wild)!;
    w.game.world.entities.add(eagle, C.Wild, { ...wild, hungry: true, state: 'idle', stateUntil: 0 });
    // Up in the air the archer sees it over open sky.
    expect(w.readers.pathing.lineOfFire(start, w.index(25, 20, Z + 2))).toBe(true);
    w.until((t) => t.events('FlierSwooped').length > 0, 200);
    expect(w.events('FlierSwooped')[0]).toMatchObject({ id: eagle, species: 'crag_eagle' });
    expect(w.game.world.entities.get(eagle, C.Wild)?.state).toBe('attack');
    w.until((t) => t.events('ProjectileFired').some((e) => e['shooterId'] === archer && e['targetId'] === eagle), 400);
    expect(w.events('ProjectileFired').some((e) => e['shooterId'] === archer && e['targetId'] === eagle)).toBe(true);
  });

  it('a roof keeps it off: a dwarf under one is no quarry', () => {
    const w = arena('fliers-roof');
    w.until((t) => t.readers.calendar.isDaylight, 2000);
    const granite = registry.table('materials').index('granite');
    // A roofed shelter: a floor slab over the dwarf's tile and its neighbours.
    for (let dx = -2; dx <= 2; dx += 1) for (let dy = -2; dy <= 2; dy += 1) w.carve(w.index(20 + dx, 20 + dy, Z + 1), TileKind.Floor, granite);
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const eagle = w.spawnCreature('crag_eagle', w.index(25, 20, Z + 2), 'wild');
    const wild = w.game.world.entities.get(eagle, C.Wild)!;
    w.game.world.entities.add(eagle, C.Wild, { ...wild, hungry: true, state: 'idle', stateUntil: 0 });
    w.step(200);
    expect(w.events('FlierSwooped')).toHaveLength(0);
  });
});
