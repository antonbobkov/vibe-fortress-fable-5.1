/**
 * 16 § Squads, where two of its rules meet: a party that walks in as one and a squad of it that is sent home, going together and those who
 * keep the post when the squad goes for a beast by itself, an order called off and a new one given while the game stands still.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad } from '@core/components';
import type { EntityId } from '@core/types';
import { GATHER_WAIT_TICKS } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

const ROW = 60;
const DEEP = Z - 4;
const POST = 40;

/** Squads of spearmen at the given columns of a gallery in the rock, and crawlers that sleep at the given columns. */
function cave(seed: string, squads: readonly (readonly number[])[], prey: readonly number[] = [94]) {
  const w = new TestWorld({ seed: `meet-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.digRoom(10, ROW, DEEP, 86, 1);
  for (let x = 9; x <= 96; x += 1) w.discover(w.index(x, ROW, DEEP));
  const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
  const ids: EntityId[] = [];
  const members = squads.map((columns, k) => {
    cmd({ type: 'CreateSquad', name: `Squad ${k}` });
    const squadId = w.readers.of<CombatReader>('16').squads().find((s) => s.name === `Squad ${k}`)?.id as EntityId;
    ids.push(squadId);
    const mine = columns.map((x) => {
      const id = w.spawnDwarf({ at: w.index(x, ROW, DEEP), ageYears: 40 });
      const spear = w.spawnItem('spear', 'iron', w.index(x, ROW, DEEP));
      w.items.attachToCarrier(spear, id);
      ent.get(id, C.Equipment)!.weapon = spear;
      return id;
    });
    cmd({ type: 'SetSquadMembers', squadId, members: mine });
    cmd({ type: 'SetSquadMode', squadId, mode: 'active' });
    cmd({ type: 'SetSquadStation', squadId, tile: w.index(POST, ROW, DEEP) });
    return mine;
  });
  const crawlers = prey.map((x) => {
    const id = w.spawnCreature('cave_crawler', w.index(x, ROW, DEEP), 'hostile:cavern');
    ent.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
    return id;
  });
  w.step(1);
  const order = (k: number, o: Record<string, unknown>): void => cmd({ type: 'SquadOrder', squadId: ids[k], order: o });
  const x = (id: EntityId | undefined): number => ent.get(id as EntityId, C.Position)?.x ?? -1;
  return { w, ent, ids, members, crawlers, cmd, order, x, squad: (k = 0): Squad => ent.get(ids[k] as EntityId, C.Squad) as Squad };
}

describe('a party that walks in as one', () => {
  it.each<[string, (f: ReturnType<typeof cave>) => void]>([
    ['called off', (f) => f.order(1, { kind: 'cancel' })],
    ['put on hold', (f) => f.cmd({ type: 'SetSquadStance', squadId: f.ids[1], stance: 'hold' })],
    ['dismissed', (f) => { f.order(1, { kind: 'cancel' }); f.cmd({ type: 'SetSquadMode', squadId: f.ids[1], mode: 'off' }); }],
  ])('does not wait for a squad of it that is %s', (_, change) => {
    const f = cave('sent-home', [[38, 39, 40], [41, 42, 43]]);
    for (const k of [0, 1]) f.order(k, { kind: 'kill', targetId: f.crawlers[0] });
    f.w.until(() => f.squad().gather?.closed === true, 60);
    expect(f.squad().gather?.party).toHaveLength(6);
    f.w.step(20);
    change(f);
    f.w.step(200);
    expect(Math.min(...f.members[0]!.map(f.x))).toBeGreaterThan(60);
  });

  it('nor for one who has left for another squad on duty', () => {
    const f = cave('moved', [[38, 39, 40, 41, 42], [37]]);
    f.order(0, { kind: 'kill', targetId: f.crawlers[0] });
    f.w.until(() => f.squad().gather?.closed === true, 60);
    f.w.step(20);
    const gone = f.members[0]![0] as EntityId;
    f.cmd({ type: 'SetSquadMembers', squadId: f.ids[0], members: f.members[0]!.slice(1) });
    f.cmd({ type: 'SetSquadMembers', squadId: f.ids[1], members: [...f.members[1]!, gone] });
    f.w.step(200);
    expect(Math.min(...f.members[0]!.slice(1).map(f.x))).toBeGreaterThan(60);
  });
});

describe('a kill order called off and another given while the game stands still', () => {
  it('the new party gathers first', () => {
    const f = cave('again', [[38, 39, 40, 12]], [94, 93]);
    f.order(0, { kind: 'kill', targetId: f.crawlers[0] });
    f.w.until(() => f.squad().gather?.closed === true, GATHER_WAIT_TICKS + 10);
    for (const [k, x] of [38, 39, 40, 12].entries()) f.w.movement.teleport(f.members[0]![k] as EntityId, f.w.index(x, ROW, DEEP));
    f.order(0, { kind: 'cancel' });
    f.order(0, { kind: 'kill', targetId: f.crawlers[1] });
    f.w.step(2);
    expect(f.squad().gather).toMatchObject({ targetId: f.crawlers[1] });
    expect(f.squad().gather?.closed).toBeUndefined();
  });
});
