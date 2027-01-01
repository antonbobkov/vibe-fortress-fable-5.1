/**
 * T-1918 (play-test 72, question 2), 16 § Squads, Gathering first: a party waited six hours for one who ate, and then walked in strung out over
 * a hundred steps. Two thirds of it, and at least four, are enough; those who set out walk as one; and who waits goes to no meal and no bed.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad } from '@core/components';
import type { EntityId } from '@core/types';
import { GATHER_LEAD_STEPS, GATHER_WAIT_TICKS } from '@systems/combat/constants';
import { quorum } from '@systems/combat/gather';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

const ROW = 60;
const DEEP = Z - 4;
const POST = 40;

/** One squad of spearmen at the given columns of a gallery in the rock, its post at `POST`, food at the near end, and a sleeping crawler at the far one that it is sent to. */
function cave(seed: string, columns: readonly number[]) {
  const w = new TestWorld({ seed: `t1918-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.digRoom(10, ROW, DEEP, 86, 1);
  for (let x = 9; x <= 96; x += 1) w.discover(w.index(x, ROW, DEEP));
  w.zone('stockpile', [w.index(11, ROW, DEEP)]);
  w.spawnItem('easy_meal', 'dimcap', w.index(11, ROW, DEEP), 40);
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Squad' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]?.id as EntityId;
  const members = columns.map((x) => {
    const id = w.spawnDwarf({ at: w.index(x, ROW, DEEP), ageYears: 40 });
    const spear = w.spawnItem('spear', 'iron', w.index(x, ROW, DEEP));
    w.items.attachToCarrier(spear, id);
    ent.get(id, C.Equipment)!.weapon = spear;
    return id;
  });
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(POST, ROW, DEEP) });
  const prey = w.spawnCreature('cave_crawler', w.index(94, ROW, DEEP), 'hostile:cavern');
  ent.add(prey, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: prey } }).ok).toBe(true);
  const x = (id: EntityId | undefined): number => ent.get(id as EntityId, C.Position)?.x ?? -1;
  return { w, ent, members, x, squad: (): Squad => ent.get(squadId, C.Squad) as Squad, from: w.tick };
}

describe('T-1918 enough of a party are there', () => {
  it('two thirds and at least four, or all of four and fewer', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 11, 17].map(quorum)).toEqual([1, 2, 3, 4, 4, 4, 5, 8, 12]);
  });

  it('four of six set out at once, and the two who come late follow', () => {
    const f = cave('enough', [38, 39, 40, 41, 12, 13]);
    f.w.step(10);
    expect(f.squad().gather).toMatchObject({ closed: true, party: [...f.members.slice(0, 4)].sort((a, b) => a - b) });
    f.w.step(90);
    expect(Math.min(...f.members.slice(0, 4).map(f.x))).toBeGreaterThan(44);
    expect(f.x(f.members[4])).toBeGreaterThan(16);
  });

  it('with the time out, those who are there walk in as one too', () => {
    const f = cave('late', [38, 39, 40, 12]);
    const last = f.members[3] as EntityId;
    f.w.until(() => { f.w.movement.teleport(last, f.w.index(12, ROW, DEEP)); return f.squad().gather?.closed === true; }, GATHER_WAIT_TICKS + 10);
    expect(f.w.tick - f.from).toBeGreaterThanOrEqual(GATHER_WAIT_TICKS);
    expect(f.squad().gather?.party).toHaveLength(3);
  });

  it('nobody of them goes far ahead of the last', () => {
    const f = cave('as-one', [38, 39, 40, 41]);
    f.w.until(() => f.squad().gather?.closed === true, 60);
    f.w.step(60);
    const slow = f.members[0] as EntityId;
    // One of them is held up, twenty steps behind.
    const at = f.x(slow) - 20;
    for (let t = 0; t < 120; t += 1) { f.w.movement.teleport(slow, f.w.index(at, ROW, DEEP)); f.w.step(1); }
    const front = Math.max(...f.members.map(f.x));
    f.w.movement.teleport(slow, f.w.index(at, ROW, DEEP));
    for (let t = 0; t < 60; t += 1) { f.w.movement.teleport(slow, f.w.index(at, ROW, DEEP)); f.w.step(1); }
    expect(Math.max(...f.members.map(f.x))).toBe(front);
    // He comes up, and they go on.
    f.w.until(() => Math.max(...f.members.map(f.x)) > front, 400);
    expect(front - f.x(slow)).toBeLessThanOrEqual(GATHER_LEAD_STEPS + 1);
  });

  it('who stands and waits goes to no meal and no bed before the hunt, but for a critical need', () => {
    const f = cave('keeps', [38, 39, 12, 13]);
    f.w.step(10);
    const [a, b] = f.members as [EntityId, EntityId];
    const hold = (): void => { for (const id of f.members.slice(2)) f.w.movement.teleport(id, f.w.index(12, ROW, DEEP)); };
    const needs = (): (string | undefined)[] => [a, b].map((id) => f.ent.get(id, C.Brain)?.behavior);
    f.w.setNeed(a, 'hunger', 72);
    f.w.setNeed(b, 'rest', 80);
    const seen = new Set<string | undefined>();
    for (let t = 0; t < 120 && f.squad().gather?.closed !== true; t += 1) { hold(); f.w.step(1); needs().forEach((n) => seen.add(n)); }
    expect([...seen]).toEqual(['duty']);
    f.w.setNeed(a, 'hunger', 96);
    f.w.until(() => { hold(); return needs()[0] === 'need'; }, 100);
  });

  it('nor once they have come there, until the creature is dead', () => {
    const f = cave('there', [38, 39, 40, 41]);
    f.w.until(() => f.squad().gather?.closed === true, 60);
    for (const id of f.members) f.w.movement.teleport(id, f.w.index(82, ROW, DEEP));
    f.w.step(2);
    expect(f.squad().gather?.in).toBe(true);
    for (const id of f.members) f.w.setNeed(id, 'hunger', 72);
    const seen = new Set<string | undefined>();
    for (let t = 0; t < 120 && f.squad().orders.length > 0; t += 1) { f.w.step(1); for (const id of f.members) if (f.ent.get(id, C.Body)?.conscious === true) seen.add(f.ent.get(id, C.Brain)?.behavior); }
    expect([...seen].filter((b) => b === 'need')).toEqual([]);
  });
});
