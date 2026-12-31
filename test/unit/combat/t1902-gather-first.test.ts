/**
 * T-1902 (play-test 70, cost 1), 16 § Squads, Gathering first: three dwarves of two squads were sent at a cave crawler and came to
 * it one after another. Those sent to a monster of the caverns meet out of its sight and go in together; a rescue waits for nobody.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad } from '@core/components';
import type { EntityId } from '@core/types';
import { GATHER_TILES, GATHER_WAIT_TICKS } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

const ROW = 60;
const DEEP = Z - 4;

interface Hall { readonly station?: number; readonly door?: number; readonly beast?: string; readonly role?: string; readonly before?: (w: TestWorld, members: readonly EntityId[]) => void }

/** Squads of spearmen at the given columns of a gallery in the rock, a beast at its far end, and the order to each squad to kill it. */
function cave(seed: string, squads: readonly (readonly number[])[], { station, door, beast = 'cave_crawler', role = 'cavern_monster', before }: Hall = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.digRoom(10, ROW, DEEP, 86, 1);
  for (let x = 9; x <= 96; x += 1) w.discover(w.index(x, ROW, DEEP));
  if (door !== undefined) w.build('door', w.index(door, ROW, DEEP), 'granite');
  const combat = w.readers.of<CombatReader>('16');
  const members: EntityId[] = [];
  const ids = squads.map((columns, k) => {
    w.game.world.applyCommand({ type: 'CreateSquad', name: `Squad ${k + 1}` });
    const squadId = combat.squads().find((s) => s.name === `Squad ${k + 1}`)?.id as EntityId;
    const mine = columns.map((x) => {
      const id = w.spawnDwarf({ at: w.index(x, ROW, DEEP), ageYears: 40 });
      const spear = w.spawnItem('spear', 'iron', w.index(x, ROW, DEEP));
      w.items.attachToCarrier(spear, id);
      ent.get(id, C.Equipment)!.weapon = spear;
      return id;
    });
    members.push(...mine);
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: mine });
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    if (station !== undefined) w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(station, ROW, DEEP) });
    return squadId;
  });
  const prey = w.spawnCreature(beast, w.index(94, ROW, DEEP), role === '' ? 'wild' : 'hostile:cavern');
  if (role !== '') ent.add(prey, C.Hostile, { partyId: 0, role, behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
  w.step(1);
  before?.(w, members);
  for (const squadId of ids) expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: prey } }).ok).toBe(true);
  const x = (id: EntityId): number => ent.get(id, C.Position)?.x ?? -1;
  const squad = (k = 0): Squad => ent.get(ids[k] as EntityId, C.Squad) as Squad;
  return { w, ent, ids, members, prey, x, squad, from: w.tick };
}

describe('T-1902 a party sent to a monster of the caverns gathers first', () => {
  it('two squads meet at the post and go in together', () => {
    const f = cave('t1902-post', [[60, 45], [14]], { station: 40 });
    f.w.step(5);
    expect(f.squad(0).gather).toEqual({ targetId: f.prey, since: f.squad(0).gather?.since, tile: f.w.index(40, ROW, DEEP) });
    expect(f.squad(1).gather).toEqual(f.squad(0).gather);
    f.w.until(() => f.squad(0).gather?.closed === true, GATHER_WAIT_TICKS);
    expect(f.squad(1).gather?.closed).toBe(true);
    for (const m of f.members) expect(Math.abs(f.x(m) - 40)).toBeLessThanOrEqual(GATHER_TILES);
    // On the way in they stay together, and gather no more.
    f.w.step(100);
    const xs = f.members.map(f.x);
    expect(Math.min(...xs)).toBeGreaterThan(45);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(2 * GATHER_TILES);
  });

  it('with no post and no barracks they meet before the door on the way', () => {
    const f = cave('t1902-door', [[45, 20]], { door: 50 });
    f.w.step(3);
    expect(f.squad().gather?.tile).toBe(f.w.index(49, ROW, DEEP));
  });

  it('nobody waits for one who is down, nor longer than the time there is', () => {
    const f = cave('t1902-bed', [[41, 39, 12]], { station: 40 });
    const lies = f.ent.get(f.members[2] as EntityId, C.Body)!;
    for (let k = 0; k < 4 && f.squad().gather?.closed !== true; k += 1) { lies.conscious = false; f.w.step(1); }
    expect(f.squad().gather?.closed).toBe(true);
    // One who cannot come in time: they go in when it is out.
    const late = cave('t1902-late', [[41, 39, 12]], { station: 40 });
    const [, , last] = late.members as [EntityId, EntityId, EntityId];
    const hold = (): void => { const p = late.ent.get(last, C.Position)!; Object.assign(p, { x: 12, y: ROW, z: DEEP }); };
    hold();
    late.w.step(2);
    while (late.squad().gather?.closed !== true && late.w.tick - late.from < 2 * GATHER_WAIT_TICKS) { hold(); late.w.step(1); }
    expect(late.w.tick - late.from).toBeGreaterThanOrEqual(GATHER_WAIT_TICKS);
    expect(late.w.tick - late.from).toBeLessThanOrEqual(GATHER_WAIT_TICKS + 3);
  });

  it('with one of ours in sight of the beast, awake, they go at once', () => {
    const f = cave('t1902-rescue', [[60, 14]], { station: 40, before: (w, members) => {
      w.spawnDwarf({ at: w.index(84, ROW, DEEP) });
      const prey = w.game.world.entities.with(C.Hostile)[0] as EntityId;
      w.game.world.entities.get(prey, C.Hostile)!.behaviorState = 'wander' as never;
      expect(members).toHaveLength(2);
    } });
    f.w.step(30);
    expect(f.squad().gather?.closed).toBe(true);
    expect(f.x(f.members[0] as EntityId)).toBeGreaterThan(60);
  });

  it('a hunt has no such state, and an order called off leaves none', () => {
    const boar = cave('t1902-boar', [[60, 14]], { station: 40, beast: 'boar', role: '' });
    boar.w.step(5);
    expect('gather' in boar.squad()).toBe(false);
    const f = cave('t1902-off', [[60, 14]], { station: 40 });
    f.w.step(5);
    expect(f.squad().gather).toBeDefined();
    f.w.game.world.applyCommand({ type: 'SquadOrder', squadId: f.ids[0] as EntityId, order: { kind: 'cancel' } });
    f.w.step(2);
    expect('gather' in f.squad()).toBe(false);
  });
});
