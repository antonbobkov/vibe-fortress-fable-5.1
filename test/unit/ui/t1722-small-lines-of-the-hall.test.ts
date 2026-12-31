/** T-1722, small lines from play-test 49: who came to the feast, what its word is worth in spring, and a grazer in a land with no grass. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationReader } from '@systems/immigration';
import type { MoraleSystem } from '@systems/morale';
import { AnnouncementLog } from '@ui/announcements';
import { noGrassText } from '@ui/pasture';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function world(seed: string, startTick = 0) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, say: (event: object): string => log.announce(event as never, w.readers, w.tick)?.line.text ?? '' };
}

describe('T-1722 small lines of the hall', () => {
  it('the midwinter feast says how many of the hall came', () => {
    const { say } = world('t1722-feast');
    const feast = { type: 'MidwinterFeast', grade: 'great', again: false, came: 14, hall: 65, ale: 285, meals: 65, short: '', names: [] };
    expect(say(feast)).toBe('The midwinter feast: 285 drinks, 65 good meals, and a seat for everyone. 14 came, and drank for 65. They will talk of it till spring.');
    expect(say({ ...feast, came: 41 })).toContain('for everyone. 41 of 65 came. ');
    expect(say({ ...feast, came: 65 })).toContain('for everyone. The whole hall came. ');
    expect(say({ ...feast, grade: 'fair', short: 'ale' })).toContain('good meals. 14 of 65 came. A good evening. The barrels ran dry early.');
  });

  it('after a great feast a spirit a little short is enough in spring, and the skip names what was asked', () => {
    const spring = (spirit: number, great: boolean) => {
      const { w, say } = world('t1722-spring', TICKS_PER_YEAR - 2);
      for (let n = 0; n < 7; n += 1) w.spawnDwarf();
      for (let x = 4; x < 8; x += 1) w.spawnItem('bar', 'gold', w.index(x, 12, Z), 10);
      const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
      const set = (): void => morale.deserialize({ ...morale.serialize(), hallSpirit: spirit, hallSpiritTier: 2 }, {
        world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor('15'), readers: w.readers, register: w.game.world.registrations,
      });
      if (great) (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'held', great: 1 });
      set();
      const can = w.readers.of<ImmigrationReader>('21').eligibility().reasons;
      w.step(1);
      set();
      w.until(() => w.events('ImmigrantsArrived').length > 0 || w.events('ImmigrationSkipped').length > 0, 600);
      const skip = w.events('ImmigrationSkipped')[0];
      return [can, skip === undefined ? '' : say(skip)];
    };
    expect(spring(54, false)).toEqual([['spirit'], 'No immigrants this season: hall spirit must reach 55 (now 54, Fine).']);
    expect(spring(54, true)[0]).toEqual([]);
    expect(spring(49, true)).toEqual([['spirit'], 'No immigrants this season: hall spirit must reach 50 (now 49, Fine).']);
  });

  it('a season without immigrants for the cap names the cap and the key that raises it (play-test 71)', () => {
    const { w, say } = world('pt71-cap');
    const cap = w.readers.of<ImmigrationReader>('21').cap();
    expect(say({ type: 'ImmigrationSkipped', reason: 'cap' } as never)).toBe(`No immigrants this season: the population cap of ${cap} is reached: [p] raises it.`);
  });

  it('says that a mule would starve where the grass lies under snow, or there is none', () => {
    const { w } = world('t1722-mule');
    const { map } = w;
    const ground = (n: number, flag: TileFlag): void => { for (let k = 0; k < n; k += 1) map.setFlag(map.index(k % 40, Math.floor(k / 40), Z), flag, true); };
    ground(200, TileFlag.Grass);
    expect(noGrassText(w.readers, strings, 'mule')).toBeNull();
    ground(200, TileFlag.Snow);
    w.step(TICKS_PER_HOUR);
    ground(200, TileFlag.Snow);
    expect(noGrassText(w.readers, strings, 'mule')).toBe('A mule lives on grass, and ours lies under snow: it would starve before the thaw.');
    for (let k = 0; k < 200; k += 1) map.setFlag(map.index(k % 40, Math.floor(k / 40), Z), TileFlag.Grass, false);
    w.step(TICKS_PER_HOUR);
    expect(noGrassText(w.readers, strings, 'mule')).toBe('A mule lives on grass, and this land has too little: it would starve.');
    expect(noGrassText(w.readers, strings, 'dog')).toBeNull();
  });
});
