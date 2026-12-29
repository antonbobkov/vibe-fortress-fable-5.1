/** T-1837 (play-test 61), 12 § Work orders, For the hospital: a hospital asks for bandages from the first day, and the shops make them, splints and crutches of themselves. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type WorkOrder } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { HOSPITAL_DEFAULT_SUPPLIES } from '@systems/health/constants';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import { hospitalOrderLines } from '@ui/panels/zones';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function hall(seed: string, shops: readonly string[], cloth: number, logs: number, dwarves = 2) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ids = shops.map((type, k) => w.build(type, w.index(15 + 6 * k, 15, Z)));
  for (let k = 0; k < dwarves; k += 1) w.spawnDwarf({ at: w.index(17 + k, 19, Z), skills: { carpentry: 6, clothesmaking: 6 } });
  if (cloth > 0) w.spawnItem('cloth', 'flax_cloth', w.index(19, 20, Z), cloth);
  if (logs > 0) w.spawnItem('log', 'oak', w.index(18, 20, Z), logs);
  const zone = w.zone('hospital', [25, 26, 27].map((x) => w.index(x, 25, Z)));
  const items = w.readers.of<ItemsReader>('13');
  const reader = w.readers.of<WorkshopsReader>('12');
  const made = (order: WorkOrder): string => reader.recipe(order.recipe)?.outputs[0]?.item ?? '';
  const orders = (): string[] => ids.flatMap((id) => (w.game.world.entities.get(id, C.Workshop)?.orders ?? []).map((o) => `${o.forZoneId === zone ? 'hospital' : 'player'} ${o.remaining} ${made(o)}`));
  const lines = (): string[] => hospitalOrderLines({ readers: w.readers, registry: w.game.registry, strings } as never, w.readers.of<BuildingsReader>('14').zone(zone)!);
  const say = (workshopId: EntityId, recipeId: string) => w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order: { recipeId, mode: 'once', remaining: 1, priority: 5 } });
  return { w, ids, zone, items, orders, lines, say, midnight: () => w.step(TICKS_PER_DAY) };
}

describe('T-1837 a hospital has bandages of itself', () => {
  it('asks for bandages by default, and for no more dressings than before', () => {
    expect(HOSPITAL_DEFAULT_SUPPLIES).toMatchObject({ cloth: 6, bandages: 4, splints: 4, crutches: 2 });
  });

  it('the shops make what it lacks, out of one cloth, and then have no order for it', () => {
    const f = hall('t1837-makes', ['clothier', 'carpenter'], 5, 12);
    f.w.until(() => f.orders().length > 0, TICKS_PER_DAY + 20);
    expect(f.orders()).toEqual(['hospital 1 bandage', 'hospital 1 splint', 'hospital 2 crutch']);
    expect(f.lines()).toEqual(["Ordered at Clothier's shop #1: bandages.", "Ordered at Carpenter's workshop #1: splints.", "Ordered at Carpenter's workshop #1: crutch."]);
    f.w.until(() => f.items.count('bandage') >= 4 && f.items.count('splint') >= 4 && f.items.count('crutch') >= 2, 3 * TICKS_PER_DAY);
    expect(f.items.count('cloth')).toBe(4);
    f.midnight();
    expect(f.orders()).toEqual([]);
    expect(f.lines()).toEqual([]);
  });

  it('nothing is ordered that cannot be begun, nor what the player has ordered or wants none of', () => {
    const none = hall('t1837-none', ['clothier'], 0, 0);
    none.midnight();
    none.midnight();
    expect(none.orders()).toEqual([]);
    // Nobody is there to do it, so the orders stand as they were given.
    const own = hall('t1837-own', ['clothier', 'carpenter'], 5, 12, 0);
    own.w.step(1);
    expect(own.say(own.ids[0]!, 'make_bandages')).toEqual({ ok: true });
    expect(own.w.game.world.applyCommand({ type: 'SetHospitalSupplies', zoneId: own.zone, wants: { ...HOSPITAL_DEFAULT_SUPPLIES, crutches: 0 } }).ok).toBe(true);
    own.midnight();
    expect(own.orders()).toEqual(['player 1 bandage', 'hospital 1 splint']);
    // Without a hospital there is no order either.
    own.w.game.world.applyCommand({ type: 'RemoveZone', zoneId: own.zone } as never);
    own.midnight();
    expect(own.orders()).toEqual(['player 1 bandage']);
  });

  it('with no shop to cut them the page says that cloth serves', () => {
    const f = hall('t1837-cloth', ['carpenter'], 5, 0);
    f.w.step(1);
    expect(f.lines()).toEqual(["No bandages: cloth serves, a whole one to a wound. A clothier's shop cuts four from one."]);
  });
});
