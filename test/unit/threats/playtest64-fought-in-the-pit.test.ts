/** Play-test 64: raiders whom their own blast had cut off below were gone after two days from under the blows (18 § Party AI, Retreat). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { RETREAT_FOUGHT_DAYS, RETREAT_GIVE_UP_DAYS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const GIVE_UP = RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY;

/** Three raiders on their way home at the bottom of a pit cut in the rock, and a dwarf on its rim. */
function pit() {
  const w = new TestWorld({ seed: 't64-pit', world: 'flat-test', embark: 'none' });
  const e = w.game.world.entities;
  const rock = w.map.materialAt(w.index(0, 0, Z - 2));
  const floor = w.index(30, 30, Z - 1);
  w.carve(floor, TileKind.Floor, rock);
  w.carve(w.index(30, 30, Z), TileKind.Open, 0);
  const partyId = e.create('party');
  e.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'retreat', outcome: 'repelled',
    goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: 3 });
  const raiders = [0, 1, 2].map(() => spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', floor, 1, false));
  const dwarf = w.spawnDwarf({ at: w.index(30, 29, Z) });
  const left = (): EntityId[] => raiders.filter((m) => e.alive(m));
  /** Plays on with the dwarf at the first of them, whatever she makes of it herself. */
  const fought = (ticks: number): void => {
    for (let t = 0; t < ticks && left().length > 0; t += 1) {
      const p = e.get(dwarf, C.Position)!;
      p.x = 30; p.y = 29; p.z = Z;
      w.game.world.services.combat!.setTarget(dwarf, left()[0]!);
      w.step(1);
    }
  };
  return { w, left, fought };
}

describe('raiders with no way home are not gone while the hall is at them (play-test 64)', () => {
  it('two days up, all of them stay while a dwarf has one for a quarry, and go when she lets off', () => {
    const { w, left, fought } = pit();
    w.step(GIVE_UP - 60);
    expect(left()).toHaveLength(3);
    fought(200);
    expect(left()).toHaveLength(3);
    w.game.world.services.combat!.clearTarget(w.game.world.entities.with(C.Brain)[0]!);
    w.step(60);
    expect(left()).toHaveLength(0);
  }, 60_000);

  it('not for ever: a day more at the most', () => {
    const { w, left, fought } = pit();
    w.step(GIVE_UP - 60);
    fought(RETREAT_FOUGHT_DAYS * TICKS_PER_DAY);
    expect(left()).toHaveLength(3);
    fought(120);
    expect(left()).toHaveLength(0);
  }, 60_000);
});
