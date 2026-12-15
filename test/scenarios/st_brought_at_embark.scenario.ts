/**
 * `acceptance-tests.md` st_brought_at_embark (`12` § Studies, Brought): each preset's party brings
 * exactly the workshops its crafts at level 5 name: Balanced and Farmstead none, Miner's Guild the
 * wood furnace, the smelter and the mechanic's (smelting 5, mechanics 5), Warband the forge
 * (armorsmithing 5). The worlds arrive as a new game does with `STUDIES_AT_EMBARK` on (T-1227).
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import { TestWorld } from './test-world';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';

const EXPECTED: Readonly<Record<string, readonly string[]>> = {
  balanced: [], farmstead: [], miner_s_guild: ['mechanic', 'smelter', 'wood_furnace'], warband: ['forge'],
};

const scenario: Scenario = {
  id: 'st_brought_at_embark', milestone: 8, seed: 'st-brought-embark', world: 'flat-test', embark: 'none',
  run: () => {
    for (const [preset, brought] of Object.entries(EXPECTED)) {
      // A new game's arrival, as with STUDIES_AT_EMBARK on: the study state begins at the arrival and
      // 12 runs the bringing check when it hears `Embarked`; its own event is seen the tick after.
      const w = new TestWorld({ seed: `st-brought-${preset}`, world: 'flat-test', embark: { preset }, studies: true });
      expect(w.readers.of<WorkshopsReader>('12').knowsWorkshop('craftdwarf'), preset).toBe(false);
      expect(w.events('WorkshopBrought'), preset).toHaveLength(0);
      w.step(2);
      const reader = w.readers.of<WorkshopsReader>('12');
      const studies = w.game.registry.table<StudyRow>('studies');
      const known = studies.ids().map((id) => studies.byId(id) as StudyRow)
        .filter((row) => row.workshop !== undefined && reader.knowsWorkshop(row.workshop)).map((row) => row.workshop as string).sort();
      expect(known, preset).toEqual(brought);
      expect(w.events('WorkshopBrought').map((e) => e['workshopType']).sort(), preset).toEqual(brought);
    }
  },
};

export default scenario;
