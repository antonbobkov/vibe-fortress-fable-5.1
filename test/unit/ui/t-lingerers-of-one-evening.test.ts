/**
 * `10` § The lingering and 24 § More than one voice: of several dead who stay on one evening the first told is
 * the first counted. The log said "That makes 3", then "2 by now", then the first of them with no number.
 */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

it('three who stay on one evening are counted in the order they are told', () => {
  const w = new TestWorld({ seed: 't-one-evening', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnItem('drink', 'ale', w.index(8, 10, Z), 100);
  w.spawnItem('fine_meal', 'dimcap', w.index(8, 11, Z), 100);
  for (const [k, name] of ['Sigrun Oakhand', 'Dagny Slate'].entries()) w.spawnDwarf({ at: w.index(10, 10 + k, Z), name });
  const dead = ['Orm Ashbrow', 'Idunn Veinbrow', 'Bjarni Grimwall'].map((name, k): EntityId => w.spawnDwarf({ at: w.index(20 + 2 * k, 20, Z), name }));
  w.step(2);
  for (const [k, id] of dead.entries()) {
    const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('CorpseCreated').length > k, 60);
  }
  w.until(() => w.events('Lingered').length >= 3, 6 * TICKS_PER_DAY);
  const stayed = w.events('Lingered');
  // One evening, and slots of the map's creatures used again: their ids do not run in the order they came.
  expect(stayed.map((e) => w.game.world.entities.get(e['id'] as EntityId, C.Lingering)!.since)).toEqual(stayed.map(() => w.game.world.entities.get(stayed[0]!['id'] as EntityId, C.Lingering)!.since));
  expect((stayed[0]!['id'] as number) > (stayed[2]!['id'] as number)).toBe(true);

  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const lines = stayed.map((e) => log.announce(e, w.readers, w.tick)!.line.text);
  expect(lines[0]).not.toMatch(/either|more/);
  expect(lines[1]).toMatch(/That makes 2|2 by now/);
  expect(lines[2]).toMatch(/That makes 3|3 by now/);
});
