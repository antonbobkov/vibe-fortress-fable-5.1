/**
 * `acceptance-tests.md` st_skill_counts (`12` § Studies, Trials): a trial by a dwarf at mechanics 3
 * adds 16 points, so the mechanic's workshop takes four trials where no skill takes six. A trial
 * counts the skill of the dwarf who does it, so the novice is kept off the mechanics labor here.
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import type { WorkshopsReader } from '@systems/workshops';

const scenario: Scenario = {
  id: 'st_skill_counts', milestone: 8, seed: 'st-skill-counts', world: 'flat-test', embark: 'none', studies: true,
  run: (w) => {
    const mason = w.build('mason', w.index(15, 15, 32));
    const skilled = w.spawnDwarf({ at: w.index(19, 17, 32), skills: { mechanics: 3 } });
    const novice = w.spawnDwarf({ at: w.index(19, 13, 32) });
    w.spawnItem('raw_stone', 'granite', w.index(15, 19, 32), 8);
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    expect(reader.trialsLeft('ws_mechanic', skilled)).toBe(4);
    expect(reader.trialsLeft('ws_mechanic', novice)).toBe(6);
    w.setLabor(novice, 'mechanics', false);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId: 'ws_mechanic' } })).toEqual({ ok: true });
    w.until(() => reader.knowsWorkshop('mechanic'), 12000);
    const trials = w.events('StudyAdvanced');
    // A level may be gained on the way, and a trial then adds more: never more than four trials.
    expect(trials.length).toBeLessThanOrEqual(4);
    expect(trials.length).toBeGreaterThanOrEqual(3);
    expect(trials.every((e) => e['dwarfId'] === skilled)).toBe(true);
    expect(trials[0]?.['added']).toBe(16);
  },
};

export default scenario;
