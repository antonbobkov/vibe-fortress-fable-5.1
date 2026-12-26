/** T-1689: bandits who can take a prisoner: a leader and bows from Year 3 on, more of them, and fewer near by (27 § Strength, places.md). */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import { campHolders } from '@systems/sorties/camp';
import { NEAR_TRAVEL } from '@systems/sorties/constants';
import { placeHolders, placeStrength, withoutFallen } from '@systems/sorties/holders';
import { placeKind } from '@systems/sorties';
import { Strings } from '@ui/strings';
import { placeHeldBy } from '@ui/place-lines';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';
import { campHall } from './camp-hall';

const registry = contentRegistry();
const region = { peril: 2, civDistance: { mountainhome: 9, gloam: 9, hillfolk: 3, wildwood: 9 } };
const camp = (strength: number, year: number) => placeHolders({ kind: 'bandit_camp', grain: 500 }, strength, region, registry, year);

describe('T-1689 the bandits', () => {
  it('are all alike for two years, and from the third on have a leader in iron and bows', () => {
    expect(camp(8, 2)).toEqual([{ species: 'hillfolk_bandit', n: 8 }]);
    const holders = camp(8, 3);
    expect(holders.map((h) => [h.role, h.n])).toEqual([['captain', 1], ['archers', 2], ['warriors', 5]]);
    const men = campHolders(holders, 'storm', registry, { peril: 2 });
    expect(men.map((m) => m.kind === 'raider' && [m.role, m.gearTier, m.captain, m.at])).toEqual([
      ['captain', 3, true, 'fire'], ['archers', 1, false, 'fire'], ['archers', 1, false, 'fire'],
      ['warriors', 1, false, 'gap'], ['warriors', 1, false, 'gap'], ['warriors', 1, false, 'fire'], ['warriors', 1, false, 'fire'], ['warriors', 1, false, 'fire'],
    ]);
    // Armed so in the fight.
    const pocket = new Pocket(sortieOnCamp(sortieParty({ size: 4, skill: 'green', armour: 'leather' }), { kind: 'bandit_camp', strength: 8 }, 1));
    const { entities } = pocket.game.world;
    const items = registry.table<{ id: string }>('items');
    const materials = registry.table<{ id: string }>('materials');
    const has = (id: number): string[] => entities.with(C.Item).map((i) => entities.get(i, C.Item)!).filter((i) => i.carriedBy === id).map((i) => `${materials.byIndex(i.material)?.id} ${items.byIndex(i.type)?.id}`);
    const kits = pocket.foes.map(has);
    expect(kits.filter((k) => k.includes('iron mail_shirt'))).toHaveLength(1);
    expect(kits.filter((k) => k.some((x) => x.endsWith(' bow')))).toHaveLength(2);
  });

  it('are fewer in a camp near by', () => {
    const { strength } = placeKind(registry, 'bandit_camp');
    expect([0, 999].map((grain) => placeStrength(strength, grain, 1))).toEqual([6, 9]);
    const h = campHall();
    const place = h.reader().place(h.camp('bandit_camp'))! as { travel: number };
    const count = (travel: number): number => { place.travel = travel; return h.reader().strength(h.camp('bandit_camp')); };
    expect(count(NEAR_TRAVEL)).toBe(count(NEAR_TRAVEL + 1) - 2);
  });

  it('are told apart in the panel, and the leader is the last whom a raid has rid the camp of', () => {
    const strings = new Strings(registry);
    const say = (holders: ReturnType<typeof camp>): string => placeHeldBy(strings, registry, { holders } as never);
    expect(say(camp(8, 3))).toBe('5 Hillfolk bandits, 2 with bows and a leader in iron');
    const after = withoutFallen(camp(8, 3), [{ from: 0, until: 9, slain: [{ species: 'hillfolk_bandit', n: 6 }] }], 1);
    expect(say(after)).toBe('one with a bow and a leader in iron');
  });
});
