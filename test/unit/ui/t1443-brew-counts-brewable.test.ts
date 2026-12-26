/**
 * T-1443: play-test 29's still stood idle with "Waiting for plant (98 available)": the 98 were
 * turnips, which do not brew. The order's waiting line counts only the plants the recipe takes
 * (brewable), says how many are not, and the food warning counts no turnip as the brew's.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { AnnouncementLog } from '@ui/announcements';
import { workshopBlockText } from '@ui/messages';
import type { RecipeRow, WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('T-1443 the brew order counts brewable plants', () => {
  it('98 turnips: 0 brewable available, and no food warning for the brew', () => {
    const w = new TestWorld({ seed: 't1443', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
    const still = w.build('still', w.index(30, 30, Z), 'granite');
    w.spawnItem('plant_food', 'turnip', w.index(40, 40, Z), 98);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'once', count: 9 } })).toMatchObject({ ok: true });
    const env = { readers: w.readers, registry: w.game.registry, strings };
    const workshops = w.readers.of<WorkshopsReader>('12');
    const recipe = workshops.recipe('brew') as RecipeRow;
    const order = workshops.allOrders().find((o) => o.workshopId === still)?.order;
    expect(workshopBlockText(env, 'waiting for plant_food', recipe, order)).toContain('Waiting for brewable plant (0 available; 98 plants not brewable) — Turnip does not brew; barley, dimcap and berries do.');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    // 98 food against a season's 49: the brew takes none of it, so nothing to warn of.
    expect(log.foodOrderAlert(w.readers, w.tick)).toBeNull();
  });
});
