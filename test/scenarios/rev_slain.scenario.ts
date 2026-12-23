/** 18 § The revenant: struck down before dawn he leaves nothing, and the count of it is kept. */
import { expect } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { CAPTAIN, layNamedSkull, lying, revenant, surface, walking } from './old-battlefield';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_slain', milestone: 6, seed: 'rev-slain', world: { region: { traits: ['old_battlefield'], temper: 2 } }, embark: 'none',
  // Autumn day 1, 16:00.
  startTick: 56 * TICKS_PER_DAY + 16 * TICKS_PER_HOUR,
  run: (w) => {
    const world = w.game.world;
    layNamedSkull(w, surface(w, 60, 30));
    const slayer = w.spawnDwarf({ at: surface(w, 90, 90) });
    w.until(() => walking(w, 'revenant').length > 0, TICKS_PER_DAY);
    const id = walking(w, 'revenant')[0]!;
    // Bloodless: the head's end is his.
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: slayer, part: 'head', damageType: 'edge', amount: 10 * world.entities.get(id, C.Body)!.parts[0]!.maxHp });
    w.until(() => w.events('RevenantFell').length > 0, TICKS_PER_HOUR);
    const fell = w.events('RevenantFell')[0]!;
    expect(fell).toMatchObject({ name: CAPTAIN, by: 'slain', killerId: slayer, times: 1, again: true });
    w.step(5);
    expect(walking(w, 'revenant')).toEqual([]);
    expect(w.events('CorpseCreated').filter((e) => e['creatureId'] === id)).toEqual([]);
    expect(lying(w, fell['tile'] as number).filter((t) => t !== 'skull')).toEqual([]);
    expect(revenant(w)).toMatchObject({ state: 'unburied', risen: 1, felled: 1 });
  },
};
export default scenario;
