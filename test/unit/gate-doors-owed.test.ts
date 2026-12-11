import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-NEW (forge-door-order): a gate door waiting for an iron door the fortress no longer has is
 * cancelled and the forge asked for two more. The three-year script asked `placedIds['forge']`, which
 * on `three-years-p4-2` at shift 0 (d787274e) named the twin below of a forge `keepWorkBelow` had taken down,
 * not yet built: the order was rejected `not_found` and threw. The doors are now owed until a forge takes
 * orders (built: a forge still going up has no orders either).
 */
const sx = 46;
const sy = 46;

function gate(seed: string): { w: TestWorld; state: FortressState; system: BuildingsSystem } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  for (let y = sy - 4; y <= sy + 4; y += 1) for (let x = sx - 8; x <= sx + 2; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.spawnDwarf({ at: w.index(sx - 4, sy, HALL_Z) });
  w.step(1);
  // The south gate door is going up of iron, and no iron door is to be had.
  expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: w.index(sx, sy + 1, Z), orientation: 0, materialChoice: 'iron', priority: 3 }).ok).toBe(true);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const south = system.lastPlacedBuilding;
  const state = {
    cx: sx - 6, cy: sy - 6, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls', 'metal gate']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false,
  } as unknown as FortressState;
  return { w, state, system };
}

function doorOrders(w: TestWorld, forge: number): unknown[] {
  const door = w.game.registry.table('recipes').index('forge_door');
  return (w.game.world.entities.get(forge, C.Workshop)?.orders ?? []).filter((o) => o.recipe === door);
}

describe('T-NEW the gate\'s iron doors are owed to a forge that takes orders', () => {
  it('waits while the forge is gone, then orders the doors at the forge that stands', () => {
    const { w, state, system } = gate('forge-door-gone');
    const gone = w.build('forge', w.index(sx - 4, sy, HALL_Z));
    system.buildings.remove(gone);
    state.placedIds['forge'] = gone;
    expect(() => checkFortressDefense(w, state)).not.toThrow();
    expect(state.economy.phases.has('gate doors owed')).toBe(true);
    const forge = w.build('forge', w.index(sx - 4, sy, HALL_Z));
    state.placedIds['forge'] = forge;
    w.step(1);
    checkFortressDefense(w, state);
    expect(doorOrders(w, forge)).toEqual([expect.objectContaining({ mode: 'once', remaining: 2 })]);
    expect(state.economy.phases.has('gate doors owed')).toBe(false);
  });

  it('does not order at a forge still going up', () => {
    const { w, state, system } = gate('forge-door-twin');
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'forge', origin: w.index(sx - 4, sy, HALL_Z), orientation: 0, materialChoice: 0, priority: 3 }).ok).toBe(true);
    state.placedIds['forge'] = system.lastPlacedBuilding;
    expect(() => checkFortressDefense(w, state)).not.toThrow();
    expect(state.economy.phases.has('gate doors owed')).toBe(true);
  });
});
