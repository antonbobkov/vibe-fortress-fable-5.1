/**
 * `acceptance-tests.md` st_brought_by_migrant (`12` § Studies, Brought): a carpenter is part way
 * through the loom's study when a weaver at 6 arrives; the loom is known at once, the study's order
 * and its trial in hand go, and its points are dropped.
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import type { WorkshopsReader } from '@systems/workshops';

const scenario: Scenario = {
  id: 'st_brought_by_migrant', milestone: 8, seed: 'st-brought-migrant', world: 'flat-test', embark: 'none', studies: true,
  run: (w) => {
    const carpenter = w.build('carpenter', w.index(15, 15, 32));
    w.spawnDwarf({ at: w.index(19, 17, 32) });
    w.spawnItem('thread', 'flax_thread', w.index(20, 17, 32), 6);
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: { studyId: 'ws_loom' } })).toEqual({ ok: true });
    w.until(() => w.events('StudyAdvanced').length > 0, 3000);
    expect(reader.study('ws_loom')).toMatchObject({ done: false, points: 10 });
    const weaver = w.spawnDwarf({ at: w.index(5, 5, 32), skills: { weaving: 6 } });
    w.game.world.emit({ type: 'ImmigrantsArrived', ids: [weaver], count: 1, children: 0, guaranteed: false });
    // 12 answers on the tick the arrival is delivered; its own event is seen the tick after.
    w.step(2);
    expect(reader.knowsWorkshop('loom')).toBe(true);
    expect(w.events('WorkshopBrought').map((e) => [e['workshopType'], e['dwarfId'], e['skill']])).toEqual([['loom', weaver, 'weaving']]);
    expect(reader.ordersOf(carpenter)).toHaveLength(0);
    expect(reader.study('ws_loom')).toMatchObject({ done: true, orderedAt: null });
    w.step(600);
    expect(w.events('StudyAdvanced')).toHaveLength(1);
    expect(w.events('StudyCompleted')).toHaveLength(0);
  },
};

export default scenario;
