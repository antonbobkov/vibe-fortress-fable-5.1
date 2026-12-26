/** 16 § Squads, up for a raid (T-1716): while raiders in view are on the map an active squad takes no break and goes to bed only when worn out; after a quiet time it rests by turns. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadGame, saveGame } from '@app/game-save';
import { C, type Hostile, type Party } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { RAID_QUIET_TICKS } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';

/** Four soldiers of an active squad with no station, and a raider who stands out of sight, by the map's far edge, once `comes` is called. */
function scene(seed: string, mode: 'active' | 'train' = 'active') {
  const w = new TestWorld({ seed: `up-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const men = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(8 + 2 * k, 10, Z) }));
  const squadId = makeSquad(w, 'Guard', men, false, w.index(10, 10, Z));
  w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: null });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode });
  const at = w.index(w.map.w - 4, w.map.h - 4, Z);
  let foe = 0 as EntityId;
  const comes = (purpose: Party['purpose'] | null, hostile: Partial<Hostile> = {}): void => {
    foe = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
    const partyId = purpose === null ? 0 : ent.create('party');
    if (purpose !== null) ent.add(partyId, C.Party, { civ: 'gloam', purpose, members: [foe], leaderId: foe, state: 'loiter', goalTile: -1, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'e', size: 1 } as never);
    ent.add(foe, C.Hostile, { partyId, role: 'raider', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, ...hostile } as never);
  };
  const step = (ticks: number): void => {
    for (let k = 0; k < ticks; k += 1) {
      if (foe !== 0 && ent.alive(foe)) w.movement.teleport(foe, at);
      w.step(1);
    }
  };
  const rest = (n: number): void => { for (const id of men) for (const need of ['hunger', 'thirst', 'social', 'comfort', 'joy', 'rest'] as const) w.setNeed(id, need, need === 'rest' ? n : 0); };
  const doing = (): string[] => men.map((id) => { const b = ent.get(id, C.Brain)!; return b.behavior === 'need' ? b.activity : b.behavior; });
  return { w, men, comes, step, rest, doing, combat: w.readers.of<CombatReader>('16') };
}

describe('an active squad with raiders on the map', () => {
  it('is fetched out of bed, stays up, and sleeps when worn out', () => {
    const s = scene('bed');
    s.rest(65);
    s.step(5);
    expect(s.doing()).toEqual(['sleep', 'sleep', 'sleep', 'sleep']);
    s.comes('raid');
    s.step(3);
    expect(s.doing()).toEqual(['duty', 'duty', 'duty', 'duty']);
    s.step(3 * TICKS_PER_HOUR);
    expect(s.doing()).toEqual(['duty', 'duty', 'duty', 'duty']);
    s.w.setNeed(s.men[0]!, 'rest', 91);
    s.w.setNeed(s.men[1]!, 'thirst', 60);
    s.step(3);
    expect(s.doing()[0]).toBe('sleep');
    expect(s.doing().slice(2)).toEqual(['duty', 'duty']);
  }, 60_000);

  it('rests by turns once nobody has been fought for a while, and at ease when they are gone', async () => {
    const s = scene('turns');
    s.comes('ambush');
    s.step(3);
    s.rest(55);
    s.step(RAID_QUIET_TICKS - 10);
    expect([s.combat.raidCall(), ...s.doing()]).toEqual(['up', 'duty', 'duty', 'duty', 'duty']);
    s.step(TICKS_PER_HOUR + 20);
    expect(s.combat.raidCall()).toBe('turns');
    expect(s.doing().filter((d) => d === 'duty').length).toBe(2);
    // A load goes on as the game would have.
    const { game } = await loadGame(await saveGame(s.w.game, { kind: 'manual' }), { registry: s.w.game.registry, now: () => 0 });
    expect(game.world.readers.of<CombatReader>('16').raidCall()).toBe('turns');
    const ent = s.w.game.world.entities;
    for (const id of [...ent.with(C.Hostile)]) ent.destroy(id);
    s.step(5);
    expect([s.combat.raidCall(), ...s.doing()]).toEqual(['none', 'sleep', 'sleep', 'sleep', 'sleep']);
  }, 60_000);

  it('goes to bed as ever for a thief, for raiders in hiding, for a beast of no party, and in a drill', () => {
    for (const [name, purpose, hostile, mode] of [
      ['thief', 'thief', {}, 'active'], ['hidden', 'ambush', { stealthed: true }, 'active'], ['wild', null, {}, 'active'], ['drill', 'raid', {}, 'train'],
    ] as const) {
      const s = scene(name, mode);
      s.comes(purpose, hostile);
      s.step(3);
      s.rest(65);
      s.step(3);
      expect([name, ...s.doing()]).toEqual([name, 'sleep', 'sleep', 'sleep', 'sleep']);
    }
  }, 60_000);
});
