/**
 * 16 § Squads, where two of its rules meet: a party that walks in as one and a squad of it that is sent home, going together and those who
 * keep the post when the squad goes for a beast by itself, an order called off and a new one given while the game stands still.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { GATHER_WAIT_TICKS } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import { killCreature } from '@systems/health/tick';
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
  /** They are called to the depot for a raid abroad, at the far end (27 § The muster). */
  const abroad = (who: readonly EntityId[]): void => {
    Object.assign(w.readers.of<object>('27'), { marchTile: (id: EntityId) => (who.includes(id) ? w.index(12, ROW, DEEP) : -1) });
  };
  return { w, ent, ids, members, crawlers, cmd, order, abroad, x, squad: (k = 0): Squad => ent.get(ids[k] as EntityId, C.Squad) as Squad };
}

describe('a party that walks in as one', () => {
  it.each<[string, (f: ReturnType<typeof cave>) => void]>([
    ['called off', (f) => f.order(1, { kind: 'cancel' })],
    ['put on hold', (f) => f.cmd({ type: 'SetSquadStance', squadId: f.ids[1], stance: 'hold' })],
    ['called away to a raid abroad', (f) => f.abroad(f.members[1]!)],
    ['dead', (f) => { for (const id of f.members[1]!) killCreature({ world: f.w.game.world, readers: f.w.readers, registry: f.w.game.registry, tick: f.w.tick, emit: (e: GameEvent) => f.w.game.world.emit(e) } as unknown as TickContext, id, 'killed'); }],
    ['senseless', (f) => { for (const id of f.members[1]!) f.ent.add(id, C.Body, { ...f.ent.get(id, C.Body)!, conscious: false }); }],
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

  it('nor does a party that gathers, and goes in without those who are called away', () => {
    const f = cave('called', [[20, 21, 22], [41, 42, 43]]);
    f.abroad(f.members[0]!);
    f.w.step(1);
    for (const k of [0, 1]) f.order(k, { kind: 'kill', targetId: f.crawlers[0] });
    f.w.step(60);
    expect(f.squad(1).gather?.party).toEqual(f.members[1]);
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

describe('a hunting party saved and loaded', () => {
  it.each([1, 5, 20, 45, 90, 150, 220])('plays on as the one that was not, %i ticks in', (n) => {
    const f = cave(`saved-${n}`, [[16, 18, 22], [41, 42, 43]]);
    for (const k of [0, 1]) f.order(k, { kind: 'kill', targetId: f.crawlers[0] });
    // The first load enters a crawler put there by hand in 18's book of a cavern's beasts.
    const game = roundTrip(f.w.game).game;
    game.step(n);
    const loaded = roundTrip(game).game;
    expect(loaded.hash()).toBe(game.hash());
    for (let k = 0; k < 10; k += 1) { loaded.step(60); game.step(60); expect(loaded.hash()).toBe(game.hash()); }
  });
});
