/** 10 § Behavior selection, step 1, *Let it lie*: a dwarf shut in by a wild beast that sleeps outside his door goes about past it after three hours. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C, type Wild } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { LET_LIE_TICKS } from '@systems/dwarves/constants';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Y = 30;

function say(w: TestWorld, event: GameEvent): string {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const told = log.announce(event, w.readers, w.tick);
  return told === null ? '' : lineText(told.line, strings);
}

/** A granite room from (60, 30) to (62, 30), its one door at 59, and a bear that went for the dwarf in it and stays outside at 54. */
function shutIn(seed: string): { w: TestWorld; dwarf: EntityId; bear: EntityId; hold(state: string, ticks: number): void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 56 * TICKS_PER_DAY + 8 * TICKS_PER_HOUR });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 59; x <= 63; x++) for (let y = Y - 1; y <= Y + 1; y++) for (const z of [Z, Z + 1]) {
    if (z !== Z || y !== Y || x === 63) w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
  }
  w.build('door', w.index(59, Y, Z), 'granite');
  const dwarf = w.spawnDwarf({ at: w.index(61, Y, Z) });
  const den: TileIndex = w.index(54, Y, Z);
  const bear = w.spawnCreature('bear', den, 'wild');
  const { entities, services } = w.game.world;
  const hold = (state: string, ticks: number): void => {
    for (let k = 0; k < ticks; k++) {
      services.movement?.stopWalking(bear);
      services.movement?.teleport(bear, den);
      services.combat?.setTarget(bear, 0);
      const { defendFrom: _from, ...rest } = entities.get(bear, C.Wild) as Wild;
      entities.add(bear, C.Wild, { ...rest, state, stateUntil: w.tick + 500, hungry: false });
      w.step(1);
    }
  };
  hold('attack', 60);
  return { w, dwarf, bear, hold };
}

describe('10: a beast asleep outside the door', () => {
  const activity = (w: TestWorld, id: EntityId): string => w.game.world.entities.get(id, C.Brain)?.activity ?? '';

  it('keeps him in for three hours, is told of once, and keeps him in again when it wakes', () => {
    const { w, dwarf, hold } = shutIn('sleeping-bear');
    expect(activity(w, dwarf)).toBe('Hiding');
    hold('sleep', LET_LIE_TICKS - 20);
    expect(activity(w, dwarf)).toBe('Hiding');
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    hold('sleep', 40);
    expect(activity(w, dwarf)).not.toBe('Hiding');
    const [told] = w.events('BeastLetLie');
    expect(say(w, told!)).toMatch(/^\S.* has hidden for three hours from a bear that is asleep, and now goes round it\.$/);
    const saved = roundTrip(w.game).game;
    expect(saved.hash()).toBe(w.hash());
    hold('idle', 200);
    expect(activity(w, dwarf)).toBe('Hiding');
    // He knows it by now: asleep again it keeps him no longer.
    hold('sleep', 30);
    expect(activity(w, dwarf)).not.toBe('Hiding');
    expect(w.events('BeastLetLie')).toHaveLength(1);
  });

  it('keeps him in for as long as it is awake', () => {
    const { w, dwarf, hold } = shutIn('waking-bear');
    hold('idle', LET_LIE_TICKS * 3);
    expect(activity(w, dwarf)).toBe('Hiding');
    expect(w.events('BeastLetLie')).toEqual([]);
  });

  it('the ways of the hall lead round it out of earshot while it sleeps, and straight on when it is awake', () => {
    const { w, hold } = shutIn('bear-way');
    const walker = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const nearest = (asleep: boolean): number => {
      const { pathfinder } = w.game.pathing;
      const id = pathfinder.requestPath(walker, w.index(46, Y, Z), w.index(58, Y, Z), 'walker', 'job', {}, { faction: 'fortress' });
      for (let k = 0; k < 50 && pathfinder.path(id) === null; k++) hold(asleep ? 'sleep' : 'idle', 1);
      return Math.min(...pathfinder.path(id)!.map((t) => Math.max(Math.abs(w.game.world.map.xOf(t) - 54), Math.abs(w.game.world.map.yOf(t) - Y))));
    };
    hold('sleep', 5);
    expect(nearest(true)).toBeLessThan(3);
    hold('sleep', LET_LIE_TICKS + 20);
    // The door itself, four tiles on, is in earshot.
    expect(nearest(true)).toBe(4);
    expect(nearest(false)).toBeLessThan(3);
  });
});
