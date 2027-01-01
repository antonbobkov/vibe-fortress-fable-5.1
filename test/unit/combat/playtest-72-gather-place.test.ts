/**
 * Play-test 72, 16 § Squads, Gathering first: two squads with a post at the gate and one below were sent at a troll in the third
 * cavern, and those below climbed to the gate and came down again. Of more than one post, the one with the shortest way in all.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

const ROW = 60;
const DEEP = FLAT_TEST_SURFACE_Z - 4;

describe('play-test 72 a party gathers on its way, not behind it', () => {
  it('of two posts the one toward the creature is the meeting place, though the other is a little nearer', () => {
    const w = new TestWorld({ seed: 'pt72-gather', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    w.digRoom(10, ROW, DEEP, 86, 1);
    for (let x = 9; x <= 96; x += 1) w.discover(w.index(x, ROW, DEEP));
    const combat = w.readers.of<CombatReader>('16');
    const ids = ([[38, 26, 15], [36, 30, 60]] as const).map(([a, b, post], k) => {
      w.game.world.applyCommand({ type: 'CreateSquad', name: `Squad ${k + 1}` });
      const squadId = combat.squads().find((s) => s.name === `Squad ${k + 1}`)?.id as EntityId;
      const members = [a, b].map((x) => {
        const id = w.spawnDwarf({ at: w.index(x, ROW, DEEP), ageYears: 40 });
        const spear = w.spawnItem('spear', 'iron', w.index(x, ROW, DEEP));
        w.items.attachToCarrier(spear, id);
        ent.get(id, C.Equipment)!.weapon = spear;
        return id;
      });
      w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
      w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
      w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(post, ROW, DEEP) });
      return squadId;
    });
    const prey = w.spawnCreature('cave_crawler', w.index(94, ROW, DEEP), 'hostile:cavern');
    ent.add(prey, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
    w.step(1);
    // The first of them have 23 steps back to the post at 15, and 34 on to the one at 60.
    for (const squadId of ids) expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: prey } }).ok).toBe(true);
    w.step(3);
    for (const squadId of ids) expect(ent.get(squadId, C.Squad)?.gather?.tile).toBe(w.index(60, ROW, DEEP));
  });
});
