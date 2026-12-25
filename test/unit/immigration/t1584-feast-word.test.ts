/** T-1584, 21 § Evaluation: word of a great midwinter feast makes the spring's wave likelier and larger. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_YEAR } from '@core/constants';
import type { DwarvesSystem } from '@systems/dwarves';
import type { MoraleSystem } from '@systems/morale';
import { FEAST_WORD_PERMILLE, FEAST_WORD_SIZE, IMMIGRATION_PERMILLE } from '@systems/immigration/constants';
import { seasonRoll } from '@systems/immigration/waves';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** Seven rich and content dwarves at the turn to spring of year 2: the wave that comes, or none. */
function spring(seed: string, great: boolean): { count: number; text: string } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR - 2 });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  for (let x = 4; x < 8; x += 1) w.spawnItem('bar', 'gold', w.index(x, 12, Z), 10);
  w.step(1);
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit: 60, hallSpiritTier: 2 }, {
    world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor('15'), readers: w.readers, register: w.game.world.registrations,
  });
  if (great) (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'held', great: 1 });
  w.until(() => w.events('ImmigrantsArrived').length > 0 || w.events('ImmigrationSkipped').length > 0, 600);
  const event = w.events('ImmigrantsArrived')[0];
  if (event === undefined) console.log(w.events('ImmigrationSkipped'), w.tick);
  if (event === undefined) return { count: 0, text: '' };
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { count: Number(event['count']), text: log.announce(event, w.readers, w.tick)!.line.text };
}

const seeds = Array.from({ length: 200 }, (_, k) => `t1584-word-${k}`);
const roll = (seed: string): number => seasonRoll(new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' }).game.world.seed, 2, 0);

describe('T-1584 word of the feast', () => {
  it('turns an unlucky spring into a wave, and a lucky one\'s wave into a larger one', () => {
    const lucky = seeds.find((seed) => roll(seed) < IMMIGRATION_PERMILLE)!;
    const plain = spring(lucky, false);
    const heard = spring(lucky, true);
    expect(plain.count).toBeGreaterThan(0);
    expect(heard.count).toBe(plain.count + FEAST_WORD_SIZE);
    expect(plain.text).not.toContain('feast');
    expect(heard.text).toMatch(/ have come to join the hall\. They had heard of the feast\.$/);

    const near = seeds.find((seed) => roll(seed) >= IMMIGRATION_PERMILLE && roll(seed) < IMMIGRATION_PERMILLE + FEAST_WORD_PERMILLE)!;
    expect(spring(near, false).count).toBe(0);
    expect(spring(near, true).count).toBeGreaterThan(FEAST_WORD_SIZE);
  });
});
