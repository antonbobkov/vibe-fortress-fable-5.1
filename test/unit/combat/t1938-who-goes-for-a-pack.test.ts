/** T-1938: 16 § Squads, A beast at one of ours: who of a squad goes for a pack by itself, and stays with it. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const ROW = 60;
const POST = 30;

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
