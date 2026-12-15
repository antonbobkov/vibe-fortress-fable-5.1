import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { checkFortressWorkOrders, HALL_Z, setupThreeYearsFortress, threeYearsWorldKnowingAll } from '../scenarios/three_years_fortress';
import { checkDefenceWorks, createDefenceYear } from '../scenarios/defence_year_fortress';

/**
 * T-910: on master `ad3d199c` with T-910's site clearing, `defence_year` ended with no archery
 * target. A log moved off a fortification's tile on day 4 parted the timeline; the carpenter met
 * its first logs late, and its once order for the target stood last, behind the standing barrel
 * order, which is never met from the second season (T-522), so it was never taken. The defence
 * script now moves the target's order up with the cage and the club.
 */
describe('T-910 the defence script raises the archery target order', () => {
  it('puts the archery target ahead of the carpenter\'s standing barrel order', () => {
    const w = threeYearsWorldKnowingAll('defence-year', 2, 'none', 0);
    const fortress = setupThreeYearsFortress(w);
    const state = createDefenceYear(w, fortress);
    // A finished carpenter's workshop in a room of its own, as the fixture's own would stand.
    const x = fortress.cx + 14;
    const y = fortress.cy + 14;
    w.digRoom(x - 1, y - 1, HALL_Z, 3, 3);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) w.discover(w.index(x + dx, y + dy, HALL_Z));
    const carpenter = w.build('carpenter', w.index(x - 1, y - 1, HALL_Z), 'granite');
    fortress.placedIds['carpenter'] = carpenter;
    w.step(1);
    checkFortressWorkOrders(w, fortress);
    checkDefenceWorks(w, state);
    checkDefenceWorks(w, state);
    const recipes = w.game.registry.table('recipes');
    const orders = (w.game.world.entities.get(carpenter, C.Workshop)?.orders ?? []).map((o) => recipes.byIndex(o.recipe)?.id);
    const target = orders.indexOf('make_archery_target');
    const barrels = orders.lastIndexOf('make_barrel');
    expect(target).toBeGreaterThanOrEqual(0);
    expect(barrels).toBeGreaterThanOrEqual(0);
    expect(target, orders.join(' ')).toBeLessThan(barrels);
    expect(orders.slice(0, 3)).toEqual(['make_cage_wood', 'make_club', 'make_archery_target']);
  });
});
