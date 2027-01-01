/**
 * T-1938: 16 § Squads, A beast at one of ours: who keeps the post leaves the beast he sees to those of his squad who went for it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const ROW = 60;
const POST = 30;

/** Three in steel and two with a weapon and no armor at a post, and a dwarf who is attacked `away` tiles from it. */
function yard(seed: string, away: number, weapon = 'spear') {
  const w = new TestWorld({ seed: `keep-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
  const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
  cmd({ type: 'CreateSquad', name: 'The Red Spears' });
  const combat = w.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  const give = (id: EntityId, type: string, slot: 'weapon' | 'head' | 'body' | 'legs', material = 'steel'): void => {
    const item = w.spawnItem(type, material, w.movement.tileOf(id));
    w.items.attachToCarrier(item, id);
    if (slot === 'weapon') ent.get(id, C.Equipment)!.weapon = item;
    else ent.get(id, C.Equipment)!.armor[slot] = item;
  };
  const members = Array.from({ length: 5 }, (_, n) => {
    const id = w.spawnDwarf({ at: w.index(POST - 1 + Math.floor(n / 3), ROW - 1 + (n % 3), Z), ageYears: 40, skills: { spear: 10, dodge: 10, crossbow: 10 } });
    give(id, n < 3 ? 'spear' : weapon, 'weapon', n < 3 || weapon === 'spear' ? 'steel' : 'oak');
    if (n < 3) { give(id, 'helm', 'head'); give(id, 'mail_shirt', 'body'); give(id, 'greaves', 'legs'); }
    return id;
  });
  cmd({ type: 'SetSquadMembers', squadId, members });
  cmd({ type: 'SetSquadMode', squadId, mode: 'active' });
  cmd({ type: 'SetSquadStation', squadId, tile: w.index(POST, ROW, Z) });
  const urist = w.spawnDwarf({ at: w.index(POST + away, ROW, Z), ageYears: 40 });
  w.step(1);
  const bear = w.spawnCreature('bear', w.index(POST + away + 2, ROW, Z), 'wild');
  const at = (target: EntityId): void => {
    ent.add(bear, C.Wild, { ...ent.get(bear, C.Wild)!, state: 'attack', hungry: true, stateUntil: w.tick + TICKS_PER_DAY });
    w.game.world.services.combat?.setTarget(bear, target);
  };
  at(urist);
  return { w, ent, combat, squadId, goers: members.slice(0, 3), keepers: members.slice(3) as [EntityId, EntityId], bear, at, x: (id: EntityId): number => ent.get(id, C.Position)?.x ?? -1 };
}

describe('T-1938 who keeps the post while his squad is out for a beast', () => {
  it('stays there with the beast in sight, and the others go', () => {
    const f = yard('sees', 9);
    f.w.step(6);
    expect(f.ent.get(f.squadId, C.Squad)?.orders).toHaveLength(1);
    let near = Infinity;
    for (let t = 0; t < 60 && f.ent.alive(f.bear); t += 1) {
      f.w.step(1);
      near = Math.min(near, ...f.goers.map((m) => Math.abs(f.x(m) - f.x(f.bear))));
      const comes = f.keepers.includes(f.combat.targetOf(f.bear)) || f.keepers.some((m) => Math.abs(f.x(m) - f.x(f.bear)) <= 2);
      if (!comes) for (const m of f.keepers) { expect(f.combat.targetOf(m)).toBe(0); expect(Math.abs(f.x(m) - POST)).toBeLessThanOrEqual(1); }
    }
    expect(near).toBeLessThanOrEqual(1);
  });

  it('fights it when it turns on him or on the other who stays', () => {
    const f = yard('turns', 9);
    f.w.step(6);
    f.at(f.keepers[0]);
    f.w.step(2);
    expect(f.combat.targetOf(f.bear)).toBe(f.keepers[0]);
    expect(f.keepers.map((m) => f.combat.targetOf(m))).toEqual([f.bear, f.bear]);
  });

  it('meets any other foe as before', () => {
    const f = yard('other', 9);
    f.w.step(6);
    const goblin = f.w.spawnCreature('gloam_warrior', f.w.index(POST - 8, ROW, Z), 'hostile:gloam');
    f.w.step(2);
    expect(f.keepers.map((m) => f.combat.targetOf(m))).toEqual([goblin, goblin]);
  });
});

describe('T-1938 who goes for a pack', () => {
  it('is settled as the squad sets out: one wolf fewer on the way calls nobody of the post after the others', () => {
    const w = new TestWorld({ seed: 'keep-pack', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
    const men = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(POST + (k % 2), ROW + Math.floor(k / 2), Z), ageYears: 40, skills: { spear: 10, dodge: 10 } }));
    const squadId = makeSquad(w, 'The Red Spears', men, false, w.index(POST, ROW, Z));
    men.forEach((id, k) => { equip(w, id, w.movement.tileOf(id), { weapon: ['spear', 'steel'], body: ['mail_shirt', 'steel'], ...(k < 2 ? { head: ['helm', 'steel'], legs: ['greaves', 'steel'] } : {}) }); });
    const urist = w.spawnDwarf({ at: w.index(POST + 25, ROW, Z), ageYears: 40 });
    w.step(1);
    const wolves = [0, 1].map((k) => {
      const id = w.spawnCreature('wolf', w.index(POST + 28, ROW + k, Z), 'wild');
      ent.add(id, C.Wild, { ...ent.get(id, C.Wild)!, state: 'attack', hungry: true, stateUntil: w.tick + TICKS_PER_DAY });
      w.game.world.services.combat?.setTarget(id, urist);
      return id;
    }) as [EntityId, EntityId];
    w.step(6);
    const far = (): boolean[] => men.map((id) => (ent.get(id, C.Position)?.x ?? 0) > POST + 2);
    expect(ent.get(squadId, C.Squad)?.orders).toHaveLength(2);
    ent.destroy(wolves[0]);
    w.step(30);
    expect(ent.get(squadId, C.Squad)?.orders).toHaveLength(1);
    expect(far()).toEqual([true, true, false, false]);
  });
});
