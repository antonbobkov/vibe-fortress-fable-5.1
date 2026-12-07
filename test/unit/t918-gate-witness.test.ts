/**
 * T-918: the three-year script's gate witness (the six walls and both doors) asks for the gate only
 * in a fortress of GATE_WITNESS_POPULATION adults that has not been seen below it within
 * GATE_WALL_REBUILD_TICKS of the end. On T-909's change `three-years-p4-3` at shift 0 lost nineteen
 * dwarves to a raid and an ambush and ended Year 3 with one, a gate wall still down long past the
 * rebuild deadline, and its sweep job failed for a collapse the sweep's figures already count.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TestWorld } from '../scenarios/test-world';
import type { EconomyState } from '../scenarios/three_years_economy';
import {
  fortressWitnesses, GATE_WALL_REBUILD_TICKS, GATE_WITNESS_POPULATION, noteRoomsPopulation, ROOMS_WITNESS_POPULATION, type FortressState,
} from '../scenarios/three_years_fortress';

const Z = FLAT_TEST_SURFACE_Z;
const GATE = ['gate walls built', 'gate doors built'];

/** A fortress with no gate standing, no wall lost lately (gateWallLostTick 0), and no door broken or swapped. */
function fortress(): FortressState {
  return { cx: 20, cy: 20, z: Z, hallZ: Z - 5, placedIds: {}, economy: { phases: new Set<string>(['gate walls']), specialists: {} } as unknown as EconomyState,
    gateDoorId: 0, gateDoorId2: 0, gateWallLostTick: 0, squadId: 0 } as unknown as FortressState;
}

describe('T-918 the gate witness asks a fortress with hands to rebuild it', () => {
  it('excuses a fortress fallen to one dwarf, and asks one of GATE_WITNESS_POPULATION', () => {
    const w = new TestWorld({ seed: 't918-one', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const state = fortress();
    const gate = (): string[] => fortressWitnesses(w, state, 0).filter((m) => GATE.includes(m));
    expect(GATE_WITNESS_POPULATION).toBe(ROOMS_WITNESS_POPULATION);
    w.spawnDwarf({ at: w.index(15, 15, Z) });
    w.step(10);
    noteRoomsPopulation(w, state);
    expect(gate(), 'one dwarf is not asked for the gate').toEqual([]);
    expect(fortressWitnesses(w, state, 0), 'the squad is still asked for').toContain('the squad');

    // Immigrants bring it back to its embark size: it has GATE_WALL_REBUILD_TICKS from when it was last seen short.
    for (let k = 1; k < GATE_WITNESS_POPULATION; k += 1) w.spawnDwarf({ at: w.index(15 + k, 15, Z) });
    w.step(10);
    noteRoomsPopulation(w, state);
    expect(gate(), 'a fortress just regrown is not asked at once').toEqual([]);
    state.roomsShortTick = w.tick - GATE_WALL_REBUILD_TICKS + 1;
    expect(gate()).toEqual([]);
    state.roomsShortTick = w.tick - GATE_WALL_REBUILD_TICKS;
    expect(gate()).toEqual(GATE);
  });

  it('asks a fortress never seen short for its gate', () => {
    const w = new TestWorld({ seed: 't918-full', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const state = fortress();
    for (let k = 0; k < GATE_WITNESS_POPULATION; k += 1) w.spawnDwarf({ at: w.index(14 + k, 15, Z) });
    w.step(10);
    noteRoomsPopulation(w, state);
    expect(state.roomsShortTick).toBeUndefined();
    expect(fortressWitnesses(w, state, 0).filter((m) => GATE.includes(m))).toEqual(GATE);
  });
});
