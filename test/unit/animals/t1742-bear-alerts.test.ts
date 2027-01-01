/**
 * T-1742: `08` § Habits, What is said of a beast, and A dwarf in danger: one alert for a bear that smells a
 * body, then a note now and again, and an alert that names a dwarf before the first blow.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { BEAST_ALERTS_SEASON } from '@systems/animals/constants';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

function arena(seed: string): { w: TestWorld; log: AnnouncementLog } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(new Strings(registry), registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
  return { w, log };
}
/** A goblin's body, lying in the open. */
function body(w: TestWorld, x: number, y: number): EntityId {
  const id = w.game.world.services.spawn.item(registry.table('items').index('corpse'), registry.table('materials').index('skull_bone'), w.index(x, y, Z), 1);
  w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index('gloam_warrior'), diedTick: w.tick, wornItems: [], dwarfName: null });
  return id;
}
const alerts = (log: AnnouncementLog, word: string): string[] => log.lines.filter((l) => ['alert', 'danger'].includes(l.severity) && l.text.includes(word)).map((l) => l.text);

describe('T-1742 the bear that comes for the dead', () => {
  it('is an alert once, and a note at most afterwards, however many bodies it eats', () => {
    const { w, log } = arena('t1742-bodies');
    const lying = [0, 1, 2, 3, 4].map((n) => body(w, 40 + 2 * n, 20));
    const bear = w.spawnCreature('ice_bear', w.index(20, 20, Z), 'wild');
    const left = (): number => lying.filter((id) => w.game.world.entities.has(id, C.Item)).length;
    // Hungry again at once: a season's meals in a day.
    w.until(() => {
      const wild = w.game.world.entities.get(bear, C.Wild);
      if (wild !== undefined && wild.state !== 'forage') w.game.world.entities.add(bear, C.Wild, { ...wild, state: 'idle', stateUntil: 0, forageAt: 0 });
      return left() <= 1;
    }, 2 * TICKS_PER_DAY);
    expect(alerts(log, 'has smelled a body')).toHaveLength(1);
    expect(alerts(log, 'has smelled a body')[0]).toContain('[m] [S-k] sets a squad on it');
    expect(log.lines.filter((l) => l.text.startsWith('An ice bear has')).length).toBeLessThanOrEqual(4);
    expect(w.game.world.entities.get(bear, C.Wild)?.warned?.alerts).toBeLessThanOrEqual(BEAST_ALERTS_SEASON);
  });

  it('names a dwarf outdoors before the first blow, and says no more than three alerts in a season', () => {
    const { w, log } = arena('t1742-danger');
    body(w, 40, 20);
    const dwarf = w.spawnDwarf({ at: w.index(36, 22, Z) });
    const bear = w.spawnCreature('ice_bear', w.index(16, 20, Z), 'wild');
    const name = w.game.world.entities.get(dwarf, C.Creature)!.name!;
    w.until(() => alerts(log, name).some((t) => t.includes('is close to')) || w.events('AttackResolved').length > 0, TICKS_PER_DAY);
    expect(alerts(log, 'is close to')).toEqual([`An ice bear is close to ${name}, who is outdoors. [m] [S-k] sets a squad on it, [m] [3] calls everyone in.`]);
    expect(w.events('AttackResolved')).toHaveLength(0);
    // However often it comes near again, the season's three hold; its coming is one of them.
    for (let n = 0; n < 60; n += 1) {
      const wild = w.game.world.entities.get(bear, C.Wild)!;
      w.game.world.entities.add(bear, C.Wild, { ...wild, state: 'idle', warned: { ...wild.warned!, danger: 0 } });
      w.step(1);
    }
    expect(alerts(log, 'is close to').length + alerts(log, 'has smelled').length).toBe(BEAST_ALERTS_SEASON - 1);
  });
});
