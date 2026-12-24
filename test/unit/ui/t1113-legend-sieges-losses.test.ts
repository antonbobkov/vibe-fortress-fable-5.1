/**
 * T-1113: after three years a fortress crushed by a siege and one that grew to 72 had legends that
 * read alike. The journal now counts the fortress's dead and its worst day, and the record tells the
 * first siege outlasted ("A siege broke on the gate."), the black day ("The blackest day: 9 dwarves
 * fell.") and `Dwarves lost 9` under the numbers (24 § The legend record).
 */
import { describe, expect, it } from 'vitest';
import { composeLegend } from '@app/legend';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { InitContext } from '@core/system';
import { LegendSystem, type LegendReader, type LegendStateV1 } from '@systems/legend';
import { LEGEND_BLACK_DAY_DEATHS } from '@systems/legend/constants';
import { legendLines } from '@ui/screens/legend';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const DWARF = registry.table('creatures').index('dwarf');

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** A siege party that has already ended (state `gone`), so 18 leaves it be, and its `RaidEnded`. */
function siegeEnds(w: TestWorld, outcome: string): void {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 26, outcome,
  });
  w.game.world.emit({ type: 'RaidEnded', partyId, outcome });
  w.step(1);
}

/** `n` fortress dwarves die on this tick. */
function dwarvesDie(w: TestWorld, n: number): EntityId[] {
  const ids: EntityId[] = [];
  for (let k = 0; k < n; k += 1) {
    const id = w.spawnDwarf({ at: w.index(40 + k, 48, w.map.columnSurfaceZ(40 + k, 48)) });
    ids.push(id);
    w.game.world.emit({ type: 'CreatureDied', id, faction: 'fortress', species: DWARF, name: `Dwarf ${k}`, cause: 'wounds', killerId: 0 });
  }
  w.step(1);
  return ids;
}

describe('T-1113 the legend tells sieges and losses', () => {
  it('a siege repelled and nine deaths on one day give the siege, the black day and "Dwarves lost 9"', () => {
    const w = world('t1113-black-day');
    siegeEnds(w, 'repelled');
    const siegeTick = w.tick - 1;
    w.step(TICKS_PER_DAY);
    dwarvesDie(w, 9);
    const deathTick = w.tick - 1;
    const journal = w.readers.of<LegendReader>('24');
    expect(journal.dwarvesLost?.()).toBe(9);
    expect(journal.blackDay?.()).toEqual({ tick: deathTick, deaths: 9 });
    const record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.dwarvesLost).toBe(9);
    const ids = record.milestones.map((m) => m.id);
    expect(ids.indexOf('m_siege')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('m_black_day')).toBeGreaterThan(ids.indexOf('m_siege'));
    expect(record.milestones.find((m) => m.id === 'm_siege')?.text).toBe('A siege broke on the gate.');
    expect(record.milestones.find((m) => m.id === 'm_black_day')?.text).toBe('The blackest day: 9 dwarves fell.');
    expect(w.game.world.fortress.milestones.find((m) => m.id === 'm_siege')?.tick).toBe(siegeTick);
    const lines = legendLines(record, strings);
    // The count stands on the line under the numbers.
    const stats = lines.findIndex((line) => line.startsWith('Years '));
    expect(lines[stats + 1]).toBe('Dwarves lost 9');
  });

  it('the black day is the worst day, the first on a tie, and none below the threshold', () => {
    const w = world('t1113-worst-day');
    dwarvesDie(w, LEGEND_BLACK_DAY_DEATHS - 1);
    w.step(TICKS_PER_DAY);
    const journal = w.readers.of<LegendReader>('24');
    let record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.milestones.some((m) => m.id === 'm_black_day')).toBe(false);
    expect(record.dwarvesLost).toBe(LEGEND_BLACK_DAY_DEATHS - 1);
    dwarvesDie(w, LEGEND_BLACK_DAY_DEATHS);
    const first = w.tick - 1;
    w.step(TICKS_PER_DAY);
    dwarvesDie(w, LEGEND_BLACK_DAY_DEATHS);
    expect(journal.blackDay?.()).toEqual({ tick: first, deaths: LEGEND_BLACK_DAY_DEATHS });
    record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.milestones.filter((m) => m.id === 'm_black_day')).toHaveLength(1);
    expect(record.dwarvesLost).toBe(3 * LEGEND_BLACK_DAY_DEATHS - 1);
  });

  it('a raid is no siege; a siege that looted is not outlasted; another faction\'s dead are not the fortress\'s', () => {
    const w = world('t1113-not-a-siege');
    const entities = w.game.world.entities;
    const raid = entities.create('party');
    entities.add(raid, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0,
      arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 6, outcome: 'repelled' });
    w.game.world.emit({ type: 'RaidEnded', partyId: raid, outcome: 'repelled' });
    w.step(1);
    siegeEnds(w, 'looted');
    w.game.world.emit({ type: 'CreatureDied', id: 99999, faction: 'gloam', species: DWARF, name: 'Goblin dwarf', cause: 'wounds', killerId: 0 });
    w.step(1);
    const milestones = w.game.world.fortress.milestones.map((m) => m.id);
    expect(milestones).toContain('m_raid');
    expect(milestones).not.toContain('m_siege');
    const journal = w.readers.of<LegendReader>('24');
    expect(journal.dwarvesLost?.()).toBe(0);
    const record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.dwarvesLost).toBeUndefined();
    expect(legendLines(record, strings).some((line) => line.startsWith('Dwarves lost'))).toBe(false);
  });

  it('a journal with no deaths saves as before, and one saved before the count loads and composes as it did', () => {
    const w = world('t1113-old-journal');
    const system = new LegendSystem();
    const before: LegendStateV1 = { stateVersion: 1, peakPopulation: 7, seeded: true, deepestZ: 20, kills: [{ name: 'Orm', count: 2 }] };
    system.deserialize(before, { registry, register: { milestone: () => undefined }, world: { map: { d: 64 } } } as unknown as InitContext);
    // No new key until a fortress dwarf dies, so a fortress that lost none hashes as it did.
    expect(system.serialize()).toEqual(before);
    w.game.world.fortress.milestones.push({ id: 'm_hearth', tick: 0 });
    const record = composeLegend(w.game, null, registry, system.reader(), [], { kind: 'retired' });
    expect(record.dwarvesLost).toBeUndefined();
    expect(record.milestones.map((m) => m.id)).toEqual(['m_hearth']);
    // An older reader (a record composed from a journal without the methods) has no line either.
    const older = { peakPopulation: () => 7, deepestZ: () => 20, kills: () => [] };
    expect(composeLegend(w.game, null, registry, older, [], { kind: 'retired' }).dwarvesLost).toBeUndefined();
  });

  it('the count and the black day survive a save and load', () => {
    const w = world('t1113-save');
    dwarvesDie(w, 5);
    const state = w.game.world.scheduler.inOrder().find((s) => s.id === '24')?.serialize() as LegendStateV1;
    expect(state.lost).toBe(5);
    expect(state.blackDay?.deaths).toBe(5);
    const system = new LegendSystem();
    system.deserialize(JSON.parse(JSON.stringify(state)) as LegendStateV1, { registry, register: { milestone: () => undefined }, world: { map: { d: 64 } } } as unknown as InitContext);
    expect(system.serialize()).toEqual(state);
  });
});
