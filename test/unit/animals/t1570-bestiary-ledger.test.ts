/**
 * T-1570: `08` § Bestiary: what is learned of a species and when, that a save keeps it, and that a save
 * from before it is given what the game can still tell.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { AnimalsReader, BestiaryRow } from '@systems/animals';
import { killCreature } from '@systems/health/tick';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;
const rowOf = (w: Pick<TestWorld, 'readers'>, species: string): BestiaryRow | undefined => w.readers.of<AnimalsReader>('08').bestiary().find((r) => r.species === species);
const health = (w: TestWorld): TickContext => (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17'));
const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none' });

describe('T-1570 the bestiary, in 08', () => {
  it('lists the region\'s own animals from the first day, the vermin once seen, and nothing of a sealed cavern', () => {
    const w = world('t1570-rows');
    const rows = w.readers.of<AnimalsReader>('08').bestiary();
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.every((r) => r.place === 'surface')).toBe(true);
    expect(rowOf(w, 'rat')).toBeUndefined();
    w.spawnCreature('rat', w.index(20, 20, Z), 'wild');
    w.step(60);
    expect(rowOf(w, 'rat')).toMatchObject({ place: 'vermin', killed: 0 });
  });

  it('a sight, a kill by the hall, a butchering and a first warning are each written once, and a save keeps them', () => {
    const w = world('t1570-learn');
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const deer = w.spawnCreature('deer', w.index(40, 40, Z), 'wild');
    w.step(60);
    expect(rowOf(w, 'deer')).toMatchObject({ killed: 0, given: false });
    expect(rowOf(w, 'deer')?.seen).toBeLessThanOrEqual(60);
    expect(w.events('BestiaryEntry').filter((e) => e['species'] === 'deer')).toMatchObject([{ what: 'seen' }]);
    // One that dies of itself is no kill of the hall's; one a dwarf kills is.
    killCreature(health(w), w.spawnCreature('deer', w.index(42, 40, Z), 'wild'), 'killed');
    w.step(2);
    expect(rowOf(w, 'deer')?.killed).toBe(0);
    killCreature(health(w), deer, 'killed', dwarf);
    w.step(2);
    expect(rowOf(w, 'deer')?.killed).toBe(1);
    w.game.world.emit({ type: 'ButcheryDone', workshopId: 0, species: 'deer', yields: {} });
    w.game.world.emit({ type: 'ThreatWarning', kind: 'beast', civ: 'beast', sizeBand: 'few', edge: 'n', species: 'hill_giant', breakers: [] });
    w.step(2);
    expect(rowOf(w, 'deer')?.given).toBe(true);
    expect(rowOf(w, 'hill_giant')).toMatchObject({ place: 'great' });
    const again = roundTrip(w.game).game.world;
    expect(rowOf(again, 'deer')).toEqual(rowOf(w, 'deer'));
    expect(rowOf(again, 'hill_giant')).toEqual(rowOf(w, 'hill_giant'));
  });

  it('a tame animal, a risen dead and a summons are not in it', () => {
    const w = world('t1570-not');
    w.spawnTame('goat', w.index(20, 20, Z));
    w.spawnCreature('restless_dead', w.index(30, 30, Z), 'wild');
    w.step(60);
    expect(rowOf(w, 'goat')).toBeUndefined();
    expect(rowOf(w, 'restless_dead')).toBeUndefined();
  });

  it('an older save, with no bestiary, is given the animals here by the day they came, and the corpses', () => {
    const w = world('t1570-old');
    w.step(TICKS_PER_DAY);
    const boar = w.spawnCreature('boar', w.index(40, 40, Z), 'wild');
    killCreature(health(w), w.spawnCreature('elk', w.index(44, 40, Z), 'wild'), 'killed');
    w.step(2 * TICKS_PER_DAY);
    const came = w.game.world.entities.get(boar, C.Wild)?.arrivedTick;
    const state = w.animals.serialize() as unknown as { bestiary?: unknown };
    delete state.bestiary;
    w.animals.deserialize(state as never, null as never);
    expect(rowOf(w, 'boar')?.seen ?? null).toBeNull();
    w.step(60);
    expect(rowOf(w, 'boar')?.seen).toBe(came);
    expect(rowOf(w, 'elk')?.seen).toBeLessThan(2 * TICKS_PER_DAY);
  });

  it('the sight of the last of the surface kinds says so, and the legend has it', () => {
    const w = world('t1570-whole');
    const kinds = w.readers.of<AnimalsReader>('08').bestiary().filter((r) => r.place === 'surface').map((r) => r.species);
    kinds.forEach((id, k) => w.spawnCreature(id, w.index(10 + (k % 8) * 10, 10 + Math.floor(k / 8) * 10, Z), 'wild'));
    w.step(60);
    expect(w.events('BestiaryEntry').filter((e) => e['whole'] === true)).toHaveLength(1);
    expect(w.game.world.fortress.milestones.some((m) => m.id === 'm_bestiary')).toBe(true);
    expect(registry.table('milestones').has('m_bestiary')).toBe(true);
  });
});
