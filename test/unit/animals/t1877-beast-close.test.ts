/**
 * T-1877, `08` § Habits, A dwarf in danger: a beast that attacks on sight and forages for nothing (a warg, a wolf) is
 * told of too, hours before the first blow, and as seldom as a wolverine.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { BEAST_ALERTS_SEASON, BEAST_NEAR_RADIUS } from '@systems/animals/constants';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

function arena(seed: string): { w: TestWorld; close: () => string[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(new Strings(registry), registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
  return { w, close: () => log.lines.filter((l) => l.severity === 'alert' && l.text.includes('is close to')).map((l) => l.text) };
}
const wild = (w: TestWorld, id: EntityId): { state: string } => w.game.world.entities.get(id, C.Wild)!;
/** The beast sleeps where it is, and goes on sleeping. */
function asleep(w: TestWorld, id: EntityId): void {
  w.game.world.entities.add(id, C.Wild, { ...w.game.world.entities.get(id, C.Wild)!, state: 'sleep', stateUntil: w.tick + TICKS_PER_DAY });
}

describe('T-1877 a beast that attacks on sight is close', () => {
  it.each(['warg', 'wolf'])('a %s is told of before its first blow, naming the dwarf', (species) => {
    const { w, close } = arena(`t1877-${species}`);
    const dwarf = w.spawnDwarf({ at: w.index(30, 20, Z) });
    const name = w.game.world.entities.get(dwarf, C.Creature)!.name!;
    const beast = w.spawnCreature(species, w.index(30 - BEAST_NEAR_RADIUS + 1, 20, Z), 'wild');
    w.until(() => close().length > 0 || w.events('AttackResolved').length > 0, TICKS_PER_DAY);
    expect(close()).toEqual([`A ${species} is close to ${name}, who is outdoors. [m] [S-k] sets a squad on it, [m] [3] calls everyone in.`]);
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(wild(w, beast).state).not.toBe('attack');
  });

  it('a warg asleep near a dwarf is told of while it sleeps, once in half a day and three times a season', () => {
    const { w, close } = arena('t1877-asleep');
    w.spawnDwarf({ at: w.index(30, 20, Z) });
    const beast = w.spawnCreature('warg', w.index(18, 20, Z), 'wild');
    asleep(w, beast);
    w.step(TICKS_PER_HOUR);
    expect(close()).toHaveLength(1);
    expect(w.events('AttackResolved')).toHaveLength(0);
    for (let n = 0; n < 60; n += 1) {
      const now = w.game.world.entities.get(beast, C.Wild)!;
      w.game.world.entities.add(beast, C.Wild, { ...now, state: 'sleep', stateUntil: w.tick + TICKS_PER_DAY, warned: { ...now.warned!, danger: 0 } });
      w.step(1);
    }
    expect(close().length).toBeLessThanOrEqual(BEAST_ALERTS_SEASON);
  });

  it('says nothing of a dwarf it cannot come at, nor of a beast that attacks nobody', () => {
    const { w, close } = arena('t1877-walled');
    w.spawnDwarf({ at: w.index(30, 20, Z) });
    const granite = registry.table('materials').index('granite');
    for (let x = 16; x <= 20; x += 1) for (let y = 18; y <= 22; y += 1) {
      if (x === 16 || x === 20 || y === 18 || y === 22) w.carve(w.index(x, y, Z), TileKind.Wall, granite);
    }
    w.step(1);
    asleep(w, w.spawnCreature('warg', w.index(18, 20, Z), 'wild'));
    w.spawnCreature('elk', w.index(26, 20, Z), 'wild');
    w.step(2 * TICKS_PER_HOUR);
    expect(close()).toEqual([]);
  });
});
