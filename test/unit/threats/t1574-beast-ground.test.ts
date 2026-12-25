/** T-1574: 18 § Great beasts, The ground a beast keeps: leaving a beast alone is safe, whoever strikes back. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { BEAST_CHARGE_GROUND, BEAST_POINT_TICKS } from '@systems/threats/constants';
import type { JobsReader } from '@systems/jobs/reader';
import type { DefenseReader } from '@systems/defense/reader';
import { beastComes, beastHall, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';

/** An active squad of `n` standing by its post at (x, y). */
function guard(w: TestWorld, n: number, x: number, y: number): { squadId: EntityId; members: EntityId[] } {
  const members = Array.from({ length: n }, (_, k) => w.spawnDwarf({ at: w.index(x + k, y, Z), skills: { axe: 5 } }));
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Yard Guard' });
  const squadId = [...w.game.world.entities.with(C.Squad)].at(-1)!;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(x, y, Z) });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  return { squadId, members };
}
const blows = (w: TestWorld, by: EntityId): Record<string, unknown>[] => w.events('AttackResolved').filter((e) => e['attackerId'] === by && e['outcome'] === 'hit');

describe('the ground a beast keeps (18 § Great beasts)', () => {
  it('a soldier who strikes back begins no fight; one blow home, and it goes back to the field; a kill order begins it', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1574-ground', dwarves: 4, crops: 60 });
    const beast = beastComes(w, 'iron_boar');
    w.until(() => w.events('CropEaten').length > 0, TICKS_PER_DAY);
    const at = w.map.unpack(w.movement.tileOf(beast.id));
    const { squadId, members } = guard(w, 3, at.x + 5, at.y);
    w.until(() => blows(w, beast.id).length > 0, 200);
    const first = w.tick;
    const struckBack = (): number => w.events('AttackResolved').filter((e) => e['defenderId'] === beast.id && members.includes(Number(e['attackerId']))).length;
    w.step(BEAST_POINT_TICKS - 50);
    expect(w.tick - first).toBeLessThan(BEAST_POINT_TICKS);
    expect(blows(w, beast.id)).toHaveLength(1);
    expect(struckBack()).toBeGreaterThan(0);
    expect(w.events('BeastEngaged')).toHaveLength(0);
    expect(w.game.world.services.combat?.targetOf(beast.id)).toBe(0);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect([...dwarves, ...members].every((id) => w.game.world.entities.alive(id))).toBe(true);
    w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: beast.id } });
    w.until(() => w.events('BeastEngaged').length > 0, 600);
  }, 120_000);

  it('a digger leaves the work when it comes near, and goes back to it once it has gone', () => {
    const { w } = beastHall({ seed: 't1574-leave', crops: 40, dwarves: 1 });
    const at = { x: 60, y: 30 };
    const digger = w.spawnDwarf({ at: w.index(at.x, at.y, Z) });
    w.game.world.applyCommand({ type: 'SetLabor', dwarfId: digger, labor: 'mining', on: true });
    w.spawnItem('pick', 'copper', w.index(at.x, at.y, Z));
    w.game.world.applyCommand({ type: 'Designate', kind: 'channel', tiles: [1, 2, 3, 4, 5, 6].map((k) => w.index(at.x + k, at.y, Z)), priority: 5 });
    const jobs = w.readers.of<JobsReader>('11');
    const atWork = (): number => jobs.list().filter((j) => j.workerId === digger && w.map.yOf(j.target.ref) === at.y).length;
    w.until(() => atWork() === 1, 400);
    const beast = beastComes(w, 'iron_boar');
    w.movement.teleport(beast.id, w.index(at.x + 4, at.y - 6, Z));
    w.step(12);
    expect(atWork()).toBe(0);
    // Away from there, it leaves the ground free again.
    w.movement.teleport(beast.id, w.index(at.x - 40, at.y, Z));
    w.until(() => atWork() === 1, 600);
  }, 60_000);

  it('civilians keep out of its ground, and the ground goes with it', () => {
    const { w } = beastHall({ seed: 't1574-shun', crops: 40 });
    const defense = w.readers.of<DefenseReader>('19');
    expect(defense.fireLine()).toHaveLength(0);
    const beast = beastComes(w, 'iron_boar');
    w.until(() => w.events('CropEaten').length > 0, TICKS_PER_DAY);
    w.step(10);
    const at = w.map.unpack(w.movement.tileOf(beast.id));
    const near = w.index(at.x + BEAST_CHARGE_GROUND - 1, at.y, Z);
    expect([defense.beastGround(near), defense.underFire(near), defense.heavyFire(near)]).toEqual([true, true, false]);
    expect(defense.beastGround(w.index(at.x + BEAST_CHARGE_GROUND + 3, at.y, Z))).toBe(false);
    w.until(() => w.events('BeastLeft').length > 0, 6 * TICKS_PER_DAY);
    w.step(10);
    expect(defense.fireLine()).toHaveLength(0);
  }, 120_000);
});
