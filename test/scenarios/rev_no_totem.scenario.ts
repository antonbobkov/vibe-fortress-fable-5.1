/** T-1485: a skull that carries a name is no recipe's input; a nameless one is (12 § Operation). */
import { expect } from 'vitest';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_no_totem', milestone: 8, seed: 'rev-no-totem', world: 'flat-test', embark: 'none', surfaceWildlife: 'none',
  run: (w) => {
    const world = w.game.world;
    w.spawnDwarf({ at: w.index(40, 40, 32), skills: { crafting: 5 } });
    const shop = w.build('craftdwarf', w.index(44, 40, 32), 'granite');
    const named = w.spawnItem('skull', 'skull_bone', w.index(42, 43, 32));
    world.services.items?.setName?.(named, 'Hrolf Notchbrow');
    w.step(1);
    expect(world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'make_totem', mode: 'once', count: 1 } })).toEqual({ ok: true });
    w.step(1200);
    expect(w.events('JobCreated').filter((e) => e['jobType'] === 'craft')).toEqual([]);
    expect(w.events('ItemCrafted')).toEqual([]);
    // A nameless skull beside it is carved, and the named one left.
    w.spawnItem('skull', 'skull_bone', w.index(42, 45, 32));
    w.until(() => w.events('ItemCrafted').some((e) => e['recipeId'] === 'make_totem'), 2400);
    expect(world.entities.alive(named)).toBe(true);
  },
};
export default scenario;
