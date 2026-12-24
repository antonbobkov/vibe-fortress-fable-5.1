/** T-1572: 18 § Great beasts: old root, which gathers wood, leaves saplings, and burns. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { beastComes, beastHall, YARD, Z } from '../../scenarios/beast-arena';

describe('old root (18 § Great beasts)', () => {
  it('let be: ten logs a day, one wooden building a day and no stone one, twenty logs and it goes', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1572-root', dwarves: 4, logs: 30 });
    const wooden = w.build('carpenter', w.index(YARD.x - 12, YARD.y, Z), 'oak');
    const stone = w.build('statue', w.index(YARD.x + 2, YARD.y - 1, Z), 'granite');
    beastComes(w, 'old_root');
    w.until(() => w.events('BeastLeft').length > 0, 7 * TICKS_PER_DAY);
    const left = w.events('BeastLeft')[0];
    expect(left).toMatchObject({ outcome: 'sated', engaged: false, killed: 0, took: [{ what: 'wood', id: 'log', material: 'oak', count: 20 }] });
    expect(w.events('OutdoorWrecked').map((e) => [e['how'], e['buildingId']])).toEqual([['broken', wooden]]);
    expect(w.game.world.entities.get(stone, C.Building)).toMatchObject({ state: 'built' });
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(w.events('SaplingSown').length).toBeGreaterThan(4);
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
  }, 120_000);

  it('takes half of a hammer and a bolt, all of an axe, and twice of a fire, which stays on it', () => {
    const { w } = beastHall({ seed: 't1572-root-fire' });
    const beast = beastComes(w, 'old_root');
    const body = () => w.game.world.entities.get(beast.id, C.Body)!;
    const hurt = (damageType: string): number => {
      const before = body().parts.reduce((a, p) => a + p.hp, 0);
      w.game.world.emit({ type: 'DamageDealt', defenderId: beast.id as EntityId, part: 'torso', damageType, amount: 10, attackerId: 0, weaponId: 0 } as never);
      w.step(1);
      return before - body().parts.reduce((a, p) => a + p.hp, 0);
    };
    expect([hurt('edge'), hurt('blunt'), hurt('pierce')]).toEqual([10, 5, 5]);
    expect(beast.party().beast?.alight).toBeUndefined();
    expect(hurt('ember')).toBe(20);
    expect(beast.party().beast?.alight).toBeDefined();
    w.step(60);
    expect(w.events('TileIgnited').length).toBeGreaterThan(0);
  });
});
