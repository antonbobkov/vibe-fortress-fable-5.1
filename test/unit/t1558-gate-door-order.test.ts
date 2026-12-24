import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { checkFortressWorkOrders, HALL_Z, setupThreeYearsFortress, threeYearsWorldKnowingAll } from '../scenarios/three_years_fortress';
import { raiseGateDoorOrder } from '../scenarios/defence_year_fortress';

/**
 * T-1558: `defence_year`'s gate stood without doors at its first alert on master `ba41175d`. The mason's
 * door order waited behind a block order that is never met until a routine dig was done, whose turn a
 * shifted timeline put 35,000 ticks later. The defence script now moves the doors up while the gate waits.
 */
describe('T-1558 the defence script raises the mason\'s door order for the gate', () => {
  it('puts the doors first while a gate door is planned, and leaves the list alone otherwise', () => {
    const w = threeYearsWorldKnowingAll('defence-year', 2, 'none', 0);
    const fortress = setupThreeYearsFortress(w);
    const x = fortress.cx + 14;
    const y = fortress.cy + 14;
    w.digRoom(x - 1, y - 1, HALL_Z, 3, 3);
    // Its way out, one tile wide: a doorway.
    w.digRoom(x, y + 2, HALL_Z, 1, 2);
    for (let dy = -1; dy <= 3; dy += 1) for (let dx = -1; dx <= 1; dx += 1) w.discover(w.index(x + dx, y + dy, HALL_Z));
    const mason = w.build('mason', w.index(x - 1, y - 1, HALL_Z), 'granite');
    fortress.placedIds['mason'] = mason;
    w.step(1);
    checkFortressWorkOrders(w, fortress);
    const recipes = w.game.registry.table('recipes');
    const orders = (): (string | undefined)[] => (w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).map((o) => recipes.byIndex(o.recipe)?.id);
    const before = orders();
    expect(before.indexOf('make_door_stone')).toBeGreaterThan(before.indexOf('make_stone_block'));
    raiseGateDoorOrder(w, fortress);
    expect(orders()).toEqual(before);
    const placed = w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: w.index(x, y + 2, HALL_Z), orientation: 0, materialChoice: 0, priority: 5 });
    expect(placed).toEqual({ ok: true });
    fortress.gateDoorId = (w.game.world.scheduler.byId('14') as unknown as { lastPlacedBuilding: number }).lastPlacedBuilding;
    raiseGateDoorOrder(w, fortress);
    expect(orders()[0]).toBe('make_door_stone');
    expect([...orders()].sort()).toEqual([...before].sort());
  });
});
