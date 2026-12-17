/**
 * T-1315: a caravan's animals, its caged goods among them, eat the caravan's own supplies: they
 * neither hunger nor starve while it stays (20 § Party, Movement step 7; 08 § Pastures and feeding).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { CONDITION_MAX } from '@systems/animals/constants';
import { CARAVAN_STAY_DAYS } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1315 a caravan feeds its own animals', () => {
  it('keeps a caravan goat from hunger through a stay while a fortress goat beside it starves', () => {
    const w = new TestWorld({ seed: 't1315-fed', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const theirs = w.spawnTame('goat', w.index(40, 40, 32));
    const ours = w.spawnTame('goat', w.index(42, 40, 32));
    ent.add(theirs, C.Creature, { ...ent.get(theirs, C.Creature)!, faction: 'trader:hillfolk' });
    for (const id of [theirs, ours]) ent.add(id, C.Tame, { ...ent.get(id, C.Tame)!, condition: CONDITION_MAX - 1 });
    w.step(2 * TICKS_PER_DAY / 24);
    expect(w.events('AnimalStarving').map((e) => e['id'])).toEqual([ours]);
    w.step(CARAVAN_STAY_DAYS * TICKS_PER_DAY);
    expect(w.events('AnimalStarving').some((e) => e['id'] === theirs)).toBe(false);
    expect(w.events('Starvation').some((e) => e['id'] === theirs)).toBe(false);
    expect(ent.alive(theirs)).toBe(true);
    expect(ent.get(theirs, C.Tame)?.condition).toBe(CONDITION_MAX - 1);
  });
});
