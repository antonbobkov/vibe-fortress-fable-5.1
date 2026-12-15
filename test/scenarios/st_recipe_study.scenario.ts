/**
 * `acceptance-tests.md` st_recipe_study (`12` § Studies): a known mason's makes no statue until the
 * statuary is worked out there; a mason at 5 adds 20 a trial, so eight trials of stone do it, and
 * the statue, the bone statue and the mounted skull may then be ordered.
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import type { WorkshopsReader } from '@systems/workshops';

const scenario: Scenario = {
  id: 'st_recipe_study', milestone: 8, seed: 'st-recipe-study', world: 'flat-test', embark: 'none', studies: true,
  run: (w) => {
    const mason = w.build('mason', w.index(15, 15, 32));
    const dwarf = w.spawnDwarf({ at: w.index(19, 17, 32), skills: { masonry: 5 } });
    w.spawnItem('raw_stone', 'granite', w.index(20, 17, 32), 10);
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    const order = (o: Record<string, unknown>): { ok: boolean } =>
      w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: o }) as { ok: boolean };
    expect(reader.knowsRecipe('make_statue')).toBe(false);
    expect(order({ recipeId: 'make_statue', count: 1 }).ok).toBe(false);
    expect(reader.trialsLeft('mason_statuary', dwarf)).toBe(8);
    expect(order({ studyId: 'mason_statuary' }).ok).toBe(true);
    w.until(() => reader.knowsRecipe('make_statue'), 15000);
    const trials = w.events('StudyAdvanced');
    expect(trials.length).toBeLessThanOrEqual(8);
    expect(trials[0]?.['added']).toBe(20);
    expect(w.events('StudyCompleted').map((e) => [e['studyId'], e['opens']])).toEqual([['mason_statuary', 'recipes']]);
    for (const id of ['make_statue', 'make_statue_bone', 'mount_skull']) expect(reader.knowsRecipe(id), id).toBe(true);
    expect(order({ recipeId: 'make_statue', count: 1 }).ok).toBe(true);
  },
};

export default scenario;
