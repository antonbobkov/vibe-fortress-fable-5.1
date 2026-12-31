/**
 * T-1903 (play-test 70, cost 1): one crossbow in a squad of three went to whoever came first in the list, and the squad's one
 * crossbow master got an axe (16 § Equipment, Who shoots).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

/** The Warband preset's three fighters with two swords, a crossbow and 25 bolts in store, and a squad that shoots. */
function warband(seed: string, crossbows = 1) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 2; k += 1) w.spawnItem('short_sword', 'iron', w.index(30 + k, 30, Z), 1, 1);
  for (let k = 0; k < crossbows; k += 1) w.spawnItem('crossbow', 'oak', w.index(33 + k, 30, Z), 1, 1);
  w.spawnItem('bolt', 'iron', w.index(30, 31, Z), 25, 1);
  const snorri = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 40, skills: { axe: 5 } });
  const palnir = w.spawnDwarf({ at: w.index(21, 20, Z), ageYears: 40, skills: { axe: 2 } });
  const torunn = w.spawnDwarf({ at: w.index(22, 20, Z), ageYears: 40, skills: { crossbow: 5 } });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Cold Bolts' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment: { ranged: true } });
  const { entities } = w.game.world;
  const join = (members: EntityId[]): void => { expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members }).ok).toBe(true); };
  const holds = (id: EntityId): string => {
    const item = entities.get(entities.get(id, C.Equipment)?.weapon ?? 0, C.Item);
    return item === undefined ? '' : w.game.registry.table('items').idOf(item.type);
  };
  const bolts = (id: EntityId): number => entities.with(C.Item).reduce((n, i) => {
    const it = entities.get(i, C.Item);
    return n + (it?.carriedBy === id && w.game.registry.table('items').idOf(it.type) === 'bolt' ? it.count : 0);
  }, 0);
  return { w, snorri, palnir, torunn, join, holds, bolts, squadId };
}

describe('T-1903 the crossbow to who can shoot', () => {
  it('whatever the order of the members, the one who shoots best has the crossbow and the bolts, and the others a sword', () => {
    for (const order of [[0, 1, 2], [2, 0, 1], [1, 2, 0]]) {
      const s = warband(`t1903-${order.join('')}`);
      const all = [s.snorri, s.palnir, s.torunn];
      s.join(order.map((k) => all[k] as EntityId));
      expect(all.map(s.holds)).toEqual(['short_sword', 'short_sword', 'crossbow']);
      expect(all.map(s.bolts)).toEqual([0, 0, 25]);
    }
  });

  it('one who joins later and shoots better is given it, with the bolts; one no better is not', () => {
    const s = warband('t1903-later');
    s.join([s.snorri]);
    expect(s.holds(s.snorri)).toBe('crossbow');
    s.join([s.snorri, s.palnir]);
    expect([s.holds(s.snorri), s.holds(s.palnir)]).toEqual(['crossbow', 'short_sword']);
    s.join([s.snorri, s.palnir, s.torunn]);
    expect([s.snorri, s.palnir, s.torunn].map(s.holds)).toEqual(['short_sword', 'short_sword', 'crossbow']);
    expect([s.bolts(s.snorri), s.bolts(s.torunn)]).toEqual([0, 25]);
  });

  it('nobody puts his crossbow down with a foe in hand', () => {
    const s = warband('t1903-fight');
    s.join([s.snorri, s.palnir]);
    const wolf = s.w.spawnCreature('wolf', s.w.index(28, 20, Z), 'wild');
    s.w.game.world.services.combat!.setTarget(s.snorri, wolf);
    s.join([s.snorri, s.palnir, s.torunn]);
    expect(s.holds(s.snorri)).toBe('crossbow');
    s.w.game.world.services.combat!.setTarget(s.snorri, 0);
    s.join([s.snorri, s.palnir, s.torunn]);
    expect(s.holds(s.torunn)).toBe('crossbow');
  });

  it('with a crossbow for each, each has one', () => {
    const s = warband('t1903-enough', 3);
    s.join([s.snorri, s.palnir, s.torunn]);
    expect([s.snorri, s.palnir, s.torunn].map(s.holds)).toEqual(['crossbow', 'crossbow', 'crossbow']);
  });
});
