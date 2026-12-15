/**
 * T-1234: a fortress saves and loads while a study order waits or is under way. A study order
 * holds minus its study row's number as its `recipe`; the save writes it as the study's trial
 * recipe id (`study:<id>`) and reads it back (`save-format.md` § Versions, 12 § Studies).
 */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { checkContent, contentSourceOf, type SaveHeader } from '@app/save-manager';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { idsToStrings, referencedIds, NEGATED_ID_FIELDS } from '@core/id-fields';
import type { EntityId } from '@core/types';
import { TRIAL_PREFIX, type WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = 32;

function reader(w: { readers: { of<T>(id: string): T } }): WorkshopsReader {
  return w.readers.of<WorkshopsReader>('12');
}

/** A mason's with two study orders: the craftsdwarf's under way (one trial done), the mechanic's waiting. */
function studying(): { w: TestWorld; mason: EntityId } {
  const w = new TestWorld({ seed: 't1234-study-save', world: 'flat-test', embark: 'none' });
  w.studies();
  const mason = w.build('mason', w.index(10, 10, Z));
  w.step(1);
  w.spawnDwarf({ at: w.index(14, 14, Z) });
  w.spawnItem('raw_stone', 'granite', w.index(15, 14, Z), 5);
  for (const studyId of ['ws_craftdwarf', 'ws_mechanic']) {
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId } })).toEqual({ ok: true });
  }
  w.until(() => w.events('StudyAdvanced').length > 0, 6000);
  // Into the second trial: its job is under way when the game is saved.
  w.step(40);
  return { w, mason };
}

describe('T-1234 a save with study orders', () => {
  it('writes a study order as its study id and loads it back to the same hash; the studies go on', () => {
    const { w, mason } = studying();
    expect(reader(w).study('ws_craftdwarf')).toMatchObject({ points: 10, done: false, orderedAt: mason });
    expect(reader(w).study('ws_mechanic')).toMatchObject({ points: 0, done: false, orderedAt: mason });
    const orders = reader(w).ordersOf(mason).map((o) => o.recipe);
    expect(orders.every((r) => r < 0)).toBe(true);

    // The saved form names the studies, with the trial recipe's prefix.
    const saved = idsToStrings('Workshop', w.game.world.entities.get(mason, C.Workshop), registry) as { orders: { recipe: unknown }[] };
    expect(saved.orders.map((o) => o.recipe)).toEqual(['study:ws_craftdwarf', 'study:ws_mechanic']);
    expect(NEGATED_ID_FIELDS[0]?.prefix).toBe(TRIAL_PREFIX);

    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.game.hash());
    expect(reader(loaded.world).ordersOf(mason).map((o) => o.recipe)).toEqual(orders);
    expect(reader(loaded.world).study('ws_craftdwarf')).toMatchObject({ points: 10, done: false, orderedAt: mason });

    // Both go on as one: the craftsdwarf's is worked out after the load, and the hashes agree.
    const done = (g: typeof loaded): boolean => reader(g.world).study('ws_craftdwarf')?.done === true;
    for (let k = 0; k < 60 && !done(w.game); k += 1) {
      w.game.step(100);
      loaded.step(100);
      expect(loaded.hash()).toBe(w.game.hash());
    }
    expect(done(loaded)).toBe(true);
    expect(reader(loaded.world).knowsWorkshop('craftdwarf')).toBe(true);
    // A second save, with the mechanic's still waiting or under way, loads as well.
    expect(roundTrip(loaded).game.hash()).toBe(loaded.hash());
  });

  it('refuses a save whose study order names a study the content no longer has', () => {
    const order = (recipe: string) => ({ orders: [{ recipe, remaining: 1, mode: 'once', threshold: 0, priority: 4, materialFilter: null }], currentJobId: 0, suspended: false, assignedWorker: 0, magmaPowered: false, lastBlockedReason: null });
    const tableHas = (table: string, id: string): boolean => registry.hasTable(table) && registry.table(table).has(id);
    const ids = referencedIds({ Workshop: [[1, order('study:ws_craftdwarf')], [2, order('study:ws_gone')]] }, tableHas);
    expect(ids).toContain('ws_craftdwarf');
    expect(ids).toContain('study:ws_gone');
    const header = { contentHash: 'another' } as unknown as SaveHeader;
    expect(checkContent(header, contentSourceOf(registry), ids)).toEqual({ match: 'failed', missing: ['study:ws_gone'] });
  });
});
