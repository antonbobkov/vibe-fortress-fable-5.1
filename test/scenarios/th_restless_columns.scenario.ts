/**
 * `th_restless_columns` of `04-implementation/acceptance-tests.md` § 18 Threats (T-1482): the restless
 * dead's two nights in the open, at a cage trap, at a weapon trap and behind a door. It was written
 * before their exceptions became columns and a table; the world hash every 100 ticks (`hashes`) was the
 * same on the commit before that change and after it. T-1486 moved them from the 37th on: the wounded dead
 * no longer flee, and the one in the cage at dawn leaves its bones, its sword and a free cage. The md5 of
 * the 53, a line each, is now 56f7106d2f7c35bfd93e21ebac1a046f.
 */

import { expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { Scenario } from './runner';
import type { TestWorld } from './test-world';

const Z = FLAT_TEST_SURFACE_Z;
/** Summer day 27, midnight. */
const START = 54 * TICKS_PER_DAY;

/** The world hash at each hundredth tick of the last run. */
export const hashes: string[] = [];

function restless(w: TestWorld): EntityId[] {
  const e = w.game.world.entities;
  return e.with(C.Hostile).filter((id) => e.alive(id) && e.get(id, C.Hostile)?.role === 'restless');
}

function stepTo(w: TestWorld, day: number, hour: number): void {
  const end = day * TICKS_PER_DAY + hour * TICKS_PER_HOUR;
  while (w.tick < end) {
    w.step(1);
    if (w.tick % 100 === 0) hashes.push(w.hash());
  }
}

const scenario: Scenario = {
  id: 'th_restless_columns',
  milestone: 6,
  seed: 'th-restless-columns',
  world: { region: { traits: ['old_battlefield'], temper: 2 } },
  embark: 'none',
  startTick: START,
  setup: (w: TestWorld) => {
    hashes.length = 0;
    w.build('cage_trap', w.index(30, 24, Z), 'iron');
    w.build('weapon_trap', w.index(40, 24, Z), 'iron');
    const granite = w.game.registry.table('materials').index('granite');
    for (const x of [34, 36]) w.game.world.services.terrain.setKind(w.index(x, 24, Z), TileKind.Wall, granite);
    w.build('door', w.index(35, 24, Z), 'oak');
    const members = [0, 1, 2].map((k) => {
      const at = w.index(47 + k, 28, Z);
      const id = w.spawnDwarf({ at, ageYears: 30, skills: { axe: 6 } });
      const axe = w.spawnItem('axe', 'iron', at);
      w.game.world.entities.add(id, C.Equipment, {
        weapon: axe, shield: 0,
        armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
        clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0,
      });
      return id;
    });
    w.spawnItem('easy_meal', 'dimcap', w.index(48, 30, Z), 60);
    w.spawnItem('drink', 'ale', w.index(49, 30, Z), 60);
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Watch' }).ok).toBe(true);
    const squadId = (w.readers.of<{ squads(): { id: number }[] }>('16').squads()[0] as { id: number }).id;
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
    w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(48, 28, Z) });
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  },
  run: (w: TestWorld) => {
    const threats = w.game.world.scheduler.byId('18') as unknown as { renownVal: number };
    const move = (id: EntityId | undefined, x: number, y: number): void => {
      if (id !== undefined) w.game.world.services.movement?.teleport(id, w.index(x, y, Z));
    };
    for (const day of [56, 57]) {
      stepTo(w, day, 16);
      // Renown 72: eight a night (threat-schedules.md § The dead who rise).
      threats.renownVal = 72;
      stepTo(w, day, 20);
      const up = restless(w).filter((id) => w.game.world.entities.has(id, C.Position));
      expect(up.length, `the dead of day ${day}`).toBeGreaterThanOrEqual(5);
      move(up[0], day === 56 ? 30 : 40, 24);
      move(up[1], 35, 24);
      up.slice(2, 6).forEach((id, k) => move(id, 45 + k, 24));
      stepTo(w, day + 1, 10);
    }
    expect(w.events('RestlessRose').map((e) => e['count'])).toEqual([8, 8]);
    expect(w.events('CreatureCaged')).toHaveLength(1);
    expect(w.events('TrapTriggered').some((e) => e['kind'] === 'weapon')).toBe(true);
    expect(w.events('AttackResolved').length).toBeGreaterThan(0);
    const died = w.events('CreatureDied').map((e) => e['cause']);
    expect(died).toContain('dawn');
    expect(died).toContain('killed');
    expect(restless(w), 'none is left by day').toEqual([]);
  },
};

export default scenario;
