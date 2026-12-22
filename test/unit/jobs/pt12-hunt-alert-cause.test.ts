/**
 * Play-test 12, noted: a hunt given up at the shot says what the hunter lacks (09 § Hunting,
 * § Registrations): `HuntAbandoned { no_ammo }` while it holds its launcher and carries no
 * ammunition for it ("carries no ammunition", whatever the stockpiles hold), `{ no_weapon }` when it
 * holds no launcher at all ("holds no ranged weapon").
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** A hunter armed with a crossbow and bolts after a deer; `lose` is taken from it once the hunt starts. */
function hunt(seed: string, lose: 'bolts' | 'crossbow'): { w: TestWorld; hunter: number; target: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = w.index(20, 20, 32);
  const hunter = w.spawnDwarf({ at, skills: { hunting: 10, crossbow: 10 } });
  const weapon = w.spawnItem('crossbow', 'iron', at);
  const bolts = w.spawnItem('bolt', 'iron', at, 20);
  // More bolts it cannot fetch (forbidden) do not make the words wrong: the hunter carries none.
  // (Bolts it can fetch it fetches mid-hunt and hunts on, T-1379.)
  const spare = w.spawnItem('bolt', 'iron', w.index(10, 10, 32), 19);
  w.game.world.applyCommand({ type: 'ForbidItem', itemId: spare, on: true });
  w.game.world.entities.add(hunter, C.Equipment, { weapon, shield: 0, quiver: bolts,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 } });
  const target = w.spawnCreature('deer', w.index(35, 20, 32), 'wild');
  w.until((v) => v.events('HuntStarted').some((e) => e['hunterId'] === hunter), 300);
  w.items.destroy(lose === 'bolts' ? bolts : weapon, 'lost');
  w.until((v) => v.events('HuntAbandoned').length > 0, 50);
  return { w, hunter, target };
}

/** The alert's words for an abandoned hunt's reason, by the announcement 09 registers for it. */
function words(w: TestWorld, reason: string): string {
  const spec = w.game.world.registrations.announcements.find((a) => a.type === 'HuntAbandoned' && a.spec.oneOf?.values.includes(reason) === true);
  expect(spec?.spec.severity).toBe('alert');
  return new Strings(w.game.registry).get(spec?.spec.stringKey ?? '', { hunter: 'Ulf' });
}

describe('Play-test 12 hunt alert cause: the alert says what the hunter lacks', () => {
  it('bolts lost, crossbow held: no_ammo, "carries no ammunition"', () => {
    const { w, hunter, target } = hunt('t-new-hunt-ammo', 'bolts');
    expect(w.events('HuntAbandoned')[0]).toMatchObject({ hunterId: hunter, targetId: target, reason: 'no_ammo' });
    expect(words(w, 'no_ammo')).toBe('Ulf carries no ammunition for the hunt.');
  });

  it('crossbow lost: no_weapon, "holds no ranged weapon"', () => {
    const { w, hunter, target } = hunt('t-new-hunt-weapon', 'crossbow');
    expect(w.events('HuntAbandoned')[0]).toMatchObject({ hunterId: hunter, targetId: target, reason: 'no_weapon' });
    expect(words(w, 'no_weapon')).toBe('Ulf holds no ranged weapon for the hunt.');
  });
});
