/**
 * T-1674, 21 § Evaluation, Word of a fine room: a Grand room lowers the wealth the next wave asks, a great feast still
 * lifts it whole, the newcomers say what they heard of, and the log tells ahead when the stores would not feed them.
 */
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationSystem } from '@systems/immigration';
import type { ImmigrationReader } from '@systems/immigration/reader';
import type { ItemsReader } from '@systems/items';
import type { MoraleSystem } from '@systems/morale';
import { AnnouncementLog } from '@ui/announcements';
import { NEWCOMERS_FOOD_LEAD_DAYS } from '@ui/constants';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function initCtx(w: TestWorld, id: string) {
  return { world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor(id), readers: w.readers, register: w.game.world.registrations };
}

/** Seven content dwarves after two waves, worth 3,626 ☼; `tier` is what 14 says of their dining hall. */
function hall(seed: string, tier: number, great = false): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR - 4 });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  w.step(1);
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit: 60, hallSpiritTier: 2 }, initCtx(w, '15'));
  const im = w.game.world.scheduler.byId('21') as ImmigrationSystem;
  im.deserialize({ ...im.serialize(), wavesSoFar: 2, guaranteedDone: [true, true] }, initCtx(w, '21'));
  if (great) (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'held', great: 1 });
  w.game.world.emit({ type: 'BuildingCompleted', id: 0, value: 3626 - w.readers.of<ItemsReader>('13').wealth() } as unknown as GameEvent);
  w.step(1);
  const buildings = w.readers.of<BuildingsReader>('14') as { -readonly [K in keyof BuildingsReader]: BuildingsReader[K] };
  const zone = 77 as EntityId;
  buildings.zonesOfType = (type: string) => (type === 'dining_hall' ? [zone] : []);
  buildings.room = (id) => (id === zone ? { zoneId: zone, ownerId: 0, score: tier * 100, tier, enclosed: true, requirementsMet: true } as ReturnType<BuildingsReader['room']> : undefined);
  return w;
}
const im = (w: TestWorld): ImmigrationReader => w.readers.of<ImmigrationReader>('21');

describe('T-1674 word of a fine room', () => {
  it.each([[3, 4000, false], [4, 3500, true], [5, 2500, true]])('a room of tier %i: the next wave asks %i', (tier, need, eligible) => {
    const w = hall('t1674-bar', tier);
    expect(im(w).wealthBar()).toEqual({ wealth: 3626, need });
    expect(im(w).eligibility().eligible).toBe(eligible);
  });

  it('with a great feast nothing is asked, and the newcomers had heard of both', () => {
    const w = hall('t1638-word', 4, true);
    expect(im(w).wealthBar().need).toBe(0);
    w.until(() => w.events('ImmigrantsArrived').length + w.events('ImmigrationSkipped').length > 0, 600);
    const came = w.events('ImmigrantsArrived')[0]!;
    expect(came).toMatchObject({ feast: true, heard: 'dining_hall', heardTier: 'grand' });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(came, w.readers, w.tick)?.line.text).toContain(' They had heard of the feast, and of the dining hall.');
    expect(log.announce({ ...came, feast: undefined }, w.readers, w.tick)?.line.text).toContain(' They had heard of the dining hall.');
  });

  it('a hall short of food is told once, some days ahead', () => {
    const w = hall('t1674-food', 4);
    const log = new AnnouncementLog(strings, w.game.registry);
    const day = (n: number): number => (3 * DAYS_PER_SEASON + n - 1) * TICKS_PER_DAY;
    const at = DAYS_PER_SEASON - NEWCOMERS_FOOD_LEAD_DAYS + 1;
    expect(log.newcomersAlert(w.readers, day(at - 1))).toBeNull();
    expect(log.newcomersAlert(w.readers, day(at))?.line.text).toBe("Newcomers may come in Spring, about 3, and the stores hold 0 food: 0 days' eating for 10. Lay in more.");
    expect(log.newcomersAlert(w.readers, day(at + 1))).toBeNull();
    for (let k = 0; k < 4; k += 1) w.spawnItem('easy_meal', 'dimcap', w.index(20 + k, 20, 32), 15);
    expect(log.newcomersAlert(w.readers, day(at))).toBeNull();
  });
});
