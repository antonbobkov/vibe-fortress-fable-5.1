/**
 * T-1264 (`10` § Relationships): a dwarf keeps a few close friends, ties fade without talk, a death
 * grieves only the dead dwarf's close friends, and Look names the friends and counts the rest.
 */
import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { FRIEND_TALKS, FRIENDS_MAX, TALK_FADE_DAYS, TALKS_MAX } from '@systems/dwarves/constants';
import { closeness, fadeTies, talkedTogether } from '@systems/dwarves/ties';
import type { MoraleReader } from '@systems/morale';
import { relationsText } from '@ui/panels/look-dwarf';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

function world(seed: string, n: number): { w: TestWorld; ids: EntityId[] } {
  const w = new TestWorld({ seed, map: buildFlatTestMap(contentRegistry(), 48, 48) });
  // Two tiles apart on a row: too far to talk in passing of their own accord.
  const ids = Array.from({ length: n }, (_, i) => w.spawnDwarf({ at: w.index(4 + 3 * i, 10 + (i % 2) * 6, 32), ageYears: 30 }));
  return { w, ids };
}

function talk(w: TestWorld, a: EntityId, b: EntityId, times: number): void {
  for (let k = 0; k < times; k += 1) talkedTogether(w.game.world.entities, a, b);
}

function friendsOf(w: TestWorld, id: EntityId): EntityId[] {
  return w.readers.of<DwarvesReader>('10').friends(id);
}

function kill(w: TestWorld, id: EntityId): void {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CreatureDied').some((e) => e['id'] === id), 5);
  w.step(1);
}

describe('T-1264 close friends are few, fade, and are the ones who grieve', () => {
  it('a dwarf at the limit who makes a closer friend drops its least close one, on both sides', () => {
    const { w, ids } = world('t1264-limit', FRIENDS_MAX + 2);
    const [a, ...others] = ids as [EntityId, ...EntityId[]];
    const circle = others.slice(0, FRIENDS_MAX);
    const newcomer = others[FRIENDS_MAX]!;
    for (const b of circle) talk(w, a, b, FRIEND_TALKS);
    expect(friendsOf(w, a)).toEqual(circle);
    // As close as the least close friend is not enough: the circle is full.
    talk(w, a, newcomer, FRIEND_TALKS);
    expect(friendsOf(w, a)).not.toContain(newcomer);
    expect(friendsOf(w, newcomer)).toEqual([]);
    // One talk closer, the newcomer takes the place of the least close (the highest id on a tie).
    talk(w, a, newcomer, 1);
    const dropped = circle[circle.length - 1]!;
    expect(friendsOf(w, a)).toEqual([...circle.slice(0, -1), newcomer]);
    expect(friendsOf(w, newcomer)).toEqual([a]);
    expect(friendsOf(w, dropped)).toEqual([]);
    // The dropped one is an acquaintance still.
    expect(closeness(w.game.world.entities.get(a, C.Relationships)!, dropped)).toBe(FRIEND_TALKS);
  });

  it('closeness stops at its most, and a friend untalked to is an acquaintance again, then forgotten', () => {
    const { w, ids } = world('t1264-fade', 2);
    const [a, b] = ids as [EntityId, EntityId];
    talk(w, a, b, TALKS_MAX + 10);
    const entities = w.game.world.entities;
    expect(closeness(entities.get(a, C.Relationships)!, b)).toBe(TALKS_MAX);
    expect(friendsOf(w, a)).toEqual([b]);
    for (let fade = 1; fade <= TALKS_MAX; fade += 1) {
      fadeTies(entities, [a, b]);
      expect(closeness(entities.get(a, C.Relationships)!, b)).toBe(TALKS_MAX - fade);
      expect(friendsOf(w, a)).toEqual(TALKS_MAX - fade >= FRIEND_TALKS ? [b] : []);
      expect(friendsOf(w, b)).toEqual(TALKS_MAX - fade >= FRIEND_TALKS ? [a] : []);
    }
    expect(entities.get(a, C.Relationships)!.talkCount).toEqual([]);
  });

  it('a spouse stays a friend outside the limit and does not fade', () => {
    const { w, ids } = world('t1264-spouse', 2);
    const [a, b] = ids as [EntityId, EntityId];
    const entities = w.game.world.entities;
    for (const [x, y] of [[a, b], [b, a]] as [EntityId, EntityId][]) {
      entities.add(x, C.Relationships, { ...entities.get(x, C.Relationships)!, spouse: y, friends: [y] });
    }
    for (let fade = 0; fade < 3; fade += 1) fadeTies(entities, [a, b]);
    expect(friendsOf(w, a)).toEqual([b]);
  });

  it('a grown hall\'s many friends fall to the closest few at the fade, and a death grieves only them', () => {
    // A hall from before the limit: one dwarf friends with eight, each as close as it was talked to.
    const many = FRIENDS_MAX + 3;
    const { w, ids } = world('t1264-grief', many + 1);
    const [a, ...others] = ids as [EntityId, ...EntityId[]];
    const entities = w.game.world.entities;
    const closenessOf = (i: number): number => FRIEND_TALKS + 1 + (i % 4);
    entities.add(a, C.Relationships, { ...entities.get(a, C.Relationships)!, friends: [...others],
      talkCount: others.map((b, i) => [b, closenessOf(i)] as [EntityId, number]) });
    others.forEach((b, i) => entities.add(b, C.Relationships, { ...entities.get(b, C.Relationships)!, friends: [a], talkCount: [[a, closenessOf(i)]] }));
    // The day of the fade.
    w.until(() => w.tick > TALK_FADE_DAYS * TICKS_PER_DAY, TALK_FADE_DAYS * TICKS_PER_DAY + 10);
    const kept = friendsOf(w, a);
    expect(kept).toHaveLength(FRIENDS_MAX);
    // The closest are kept, and friendship stays mutual.
    const rel = entities.get(a, C.Relationships)!;
    const keptLow = Math.min(...kept.map((b) => closeness(rel, b)));
    for (const b of others) {
      expect(friendsOf(w, b).includes(a)).toBe(kept.includes(b));
      if (!kept.includes(b)) expect(closeness(rel, b)).toBeLessThanOrEqual(keptLow);
    }
    kill(w, a);
    const morale = w.readers.of<MoraleReader>('15');
    const grieving = others.filter((b) => morale.thoughts(b).some((t) => t.id === 'friend_died'));
    expect(grieving.sort((x, y) => x - y)).toEqual([...kept].sort((x, y) => x - y));
    // Everyone else feels the small loss of one of their own.
    for (const b of others) expect(morale.thoughts(b).some((t) => t.id === 'dwarf_died')).toBe(true);
  });

  it('Look names the close friends, closest first, and counts the acquaintances', () => {
    const { w, ids } = world('t1264-look', 5);
    const [a, b, c, d, e] = ids as [EntityId, EntityId, EntityId, EntityId, EntityId];
    talk(w, a, b, FRIEND_TALKS);
    talk(w, a, c, FRIEND_TALKS + 2);
    talk(w, a, d, 1);
    talk(w, a, e, 2);
    const strings = new Strings(w.game.registry);
    const name = (id: EntityId): string => w.game.world.entities.get(id, C.Creature)!.name;
    expect(relationsText(w.game.world.readers, strings, a)).toBe(`Relations friends: ${name(c)}, ${name(b)}; 2 acquaintances`);
    expect(relationsText(w.game.world.readers, strings, d)).toBe('Relations 1 acquaintance');
  });
});
