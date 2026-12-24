import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../scenarios/test-world';
import { KIT_FIRST } from '../scenarios/three_years_economy';
import { GATE_WALL_REBUILD_TICKS, GATE_WITNESS_POPULATION, HALL_Z, Z, checkFortressDefense, fortressWitnesses, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-844: the three-year script's gate swap stalled on its deconstruct job, which took the gate
 * door's routine priority and was never raised: on `three-years-p4-6` at shift 0 the south door's
 * job stood open 45 days beside idle masons and was taken as a siege's alert rose. The job, and the
 * door put up again, now come first. T-846: a gate door that breakers broke may still be going up at
 * the end of a run for GATE_WALL_REBUILD_TICKS after it broke or after the last alert; a door the
 * script took down itself is not excused.
 */
const sx = 46;
const sy = 46;

function gatehouse(seed: string): { w: TestWorld; state: FortressState; south: number; north: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx + 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx, sy - 6, HALL_Z, 1, 6);
  w.digRoom(sx, sy + 1, HALL_Z, 1, 8);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx + 4, sy, HALL_Z));
  for (let i = 0; i < 3; i += 1) w.spawnDwarf({ at: w.index(sx + 3 + i, sy + 1, HALL_Z) });
  w.step(1);
  const state = {
    cx: sx - 6, cy: sy - 6, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls', 'metal gate']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false,
  } as unknown as FortressState;
  return { w, state, south, north };
}

describe('T-844 the gate swap comes first', () => {
  it('raises the job that takes a gate door down to the kit\'s priority', () => {
    const { w, state, south } = gatehouse('t844-down');
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: south }).ok).toBe(true);
    state.economy.phases.add(`gate down ${south}`);
    w.step(1);
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.byKey(`deconstruct:${south}`)?.priority, 'a building\'s job takes its routine priority').toBeGreaterThan(KIT_FIRST);
    checkFortressDefense(w, state);
    expect(jobs.byKey(`deconstruct:${south}`)?.priority).toBe(KIT_FIRST);
  });

  it('puts a gate door up again at the kit\'s priority once the gate has stood', () => {
    const { w, state, south } = gatehouse('t844-up');
    checkFortressDefense(w, state);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(south);
    checkFortressDefense(w, state);
    expect(state.gateDoorId).not.toBe(south);
    expect(w.readers.of<BuildingsReader>('14').get(state.gateDoorId)?.settings['priority']).toBe(KIT_FIRST);
  });
});

/** T-918: the gate is asked only of a fortress of GATE_WITNESS_POPULATION adults; the gatehouse's three are joined by the rest. */
function crewed(seed: string): ReturnType<typeof gatehouse> {
  const g = gatehouse(seed);
  for (let k = 3; k < GATE_WITNESS_POPULATION; k += 1) g.w.spawnDwarf();
  g.w.step(1);
  return g;
}

describe('T-846 the gate doors witness', () => {
  it('excuses a door breakers broke for GATE_WALL_REBUILD_TICKS after it broke, and not one the script took down', () => {
    const broken = crewed('t846-broken');
    (broken.w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(broken.south);
    (broken.w as unknown as { seen: GameEvent[] }).seen.push({ type: 'DoorBroken', id: broken.south, tile: broken.w.index(sx, sy + 1, Z), by: 'breaker' } as unknown as GameEvent);
    checkFortressDefense(broken.w, broken.state);
    expect(fortressWitnesses(broken.w, broken.state, 0)).not.toContain('gate doors built');
    broken.state.gateDoorBrokenTick = broken.w.tick - GATE_WALL_REBUILD_TICKS;
    expect(fortressWitnesses(broken.w, broken.state, 0)).toContain('gate doors built');

    const taken = crewed('t846-taken');
    (taken.w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(taken.south);
    checkFortressDefense(taken.w, taken.state);
    expect(fortressWitnesses(taken.w, taken.state, 0)).toContain('gate doors built');
  });
});

describe('T-1211 a gate door lost any other way', () => {
  it('excuses a door a blast of any cause took, for GATE_WALL_REBUILD_TICKS', () => {
    // On `three-years-p4-6` at shift 150 a goblin porter's keg went off by a fire as its blaster packed the north door: cause `fire`, not `hostile`.
    const g = crewed('t1211-fire');
    checkFortressDefense(g.w, g.state);
    (g.w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(g.north);
    (g.w as unknown as { seen: GameEvent[] }).seen.push({ type: 'Blasted', tile: g.w.index(sx - 1, sy - 2, Z),
      tiles: [g.w.index(sx - 1, sy - 1, Z), g.w.index(sx, sy - 1, Z)], kegs: 1, cause: 'fire', byId: 0 } as unknown as GameEvent);
    checkFortressDefense(g.w, g.state);
    expect(g.state.gateDoorBrokenTick).toBe(g.w.tick);
    expect(fortressWitnesses(g.w, g.state, 0)).not.toContain('gate doors built');
    g.state.gateDoorBrokenTick = g.w.tick - GATE_WALL_REBUILD_TICKS;
    expect(fortressWitnesses(g.w, g.state, 0)).toContain('gate doors built');
  });

  it('excuses a door that stood and went with no event the script knows, and not one it took down itself', () => {
    const lost = crewed('t1211-lost');
    checkFortressDefense(lost.w, lost.state);
    (lost.w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(lost.south);
    checkFortressDefense(lost.w, lost.state);
    expect(fortressWitnesses(lost.w, lost.state, 0)).not.toContain('gate doors built');

    const swapped = crewed('t1211-swapped');
    checkFortressDefense(swapped.w, swapped.state);
    swapped.state.economy.phases.add(`gate down ${swapped.south}`);
    swapped.state.gateDoorSwapTick = swapped.w.tick - GATE_WALL_REBUILD_TICKS;
    (swapped.w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(swapped.south);
    checkFortressDefense(swapped.w, swapped.state);
    expect(swapped.state.gateDoorBrokenTick ?? 0).toBe(0);
    expect(fortressWitnesses(swapped.w, swapped.state, 0)).toContain('gate doors built');
  });
});
