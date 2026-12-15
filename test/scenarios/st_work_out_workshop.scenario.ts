/**
 * `acceptance-tests.md` st_work_out_workshop (`12` § Studies, Trials and Done): three trials of stone
 * at a mason's by a dwarf with no crafting make the craftsdwarf's workshop known; the order goes and
 * the three stones are used up.
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';

const scenario: Scenario = {
  id: 'st_work_out_workshop', milestone: 8, seed: 'st-work-out', world: 'flat-test', embark: 'none', studies: true,
  run: (w) => {
    const mason = w.build('mason', w.index(15, 15, 32));
    const dwarf = w.spawnDwarf({ at: w.index(19, 17, 32) });
    w.spawnItem('raw_stone', 'granite', w.index(20, 17, 32), 5);
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId: 'ws_craftdwarf' } })).toEqual({ ok: true });
    w.until(() => reader.knowsWorkshop('craftdwarf'), 6000);
    expect(w.events('StudyAdvanced').map((e) => e['dwarfId'])).toEqual([dwarf, dwarf, dwarf]);
    expect(w.events('StudyCompleted')).toHaveLength(1);
    expect(reader.ordersOf(mason)).toHaveLength(0);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ type: w.game.registry.table('items').index('raw_stone') })).toBe(2);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'craftdwarf', origin: w.index(30, 15, 32), orientation: 0, materialChoice: 0 })).toEqual({ ok: true });
  },
};

export default scenario;
