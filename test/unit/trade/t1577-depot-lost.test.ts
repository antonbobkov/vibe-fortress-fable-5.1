/**
 * T-1577: a caravan whose depot is gone trades at the one built in its place (20 § Movement step 4), and
 * T-1582: its guards defend the depot against the band sent to wreck it, one without guards packs up (step 5).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, ItemFlag, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { spawnHostileMember } from '@systems/threats/parties';
import { CARAVAN_STAY_DAYS, type TradeReader, type TradeSystem } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** The line the log gives an event. */
function lineOf(w: TestWorld, event: GameEvent): string | undefined {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}

function atDepot(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
  w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const breakDown = (id: EntityId): void => {
    (w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: EntityId): void } }).buildings.remove(id);
    w.step(1);
  };
  const reader = (): TradeReader => trade.reader();
  return { w, depot, trade, reader, breakDown, members: () => trade.serialize().activeCaravan! };
}

/** A trader opens the session at the depot and buys the first good on offer for gold. */
function buys(w: TestWorld, depot: EntityId): void {
  const reader = w.readers.of<TradeReader>('20');
  const trader = w.spawnDwarf({ at: w.index(46, 12, Z) });
  expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: trader, labor: 'trading', on: true })).toEqual({ ok: true });
  const bar = w.spawnItem('bar', 'gold', w.index(50, 12, Z), 40);
  w.game.world.services.items?.putIn(bar, depot);
  w.game.world.services.items?.setFlag(bar, ItemFlag.AtDepot, true);
  expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: true });
  w.until(() => reader.sessionOpen(), 2 * TICKS_PER_DAY);
  const good = reader.merchantItems()[0] as EntityId;
  expect(w.game.world.applyCommand({ type: 'TradeOffer', give: [bar], take: [good] })).toEqual({ ok: true });
  w.step(1);
  expect(w.events('TradeCompleted')).toHaveLength(1);
}

describe('T-1577 a caravan whose depot was broken', () => {
  it('says so once, waits where it stands, and trades at the depot built in its place', () => {
    const { w, depot, reader, breakDown, members } = atDepot('t1577-again');
    const goods = members().goods.length;
    const own = w.spawnItem('bar', 'gold', w.index(50, 12, Z), 1);
    w.game.world.services.items?.putIn(own, depot);
    w.game.world.services.items?.setFlag(own, ItemFlag.AtDepot, true);
    w.step(TICKS_PER_DAY);
    const left = reader().activeCaravan()!.daysRemaining;
    const standing = reader().reputation(reader().activeCaravan()!.civ);
    breakDown(depot);
    w.step(TICKS_PER_DAY / 2);
    expect(reader().activeCaravan()?.state).toBe('stranded');
    const said = w.events('CaravanWaiting');
    expect(said).toHaveLength(1);
    expect(lineOf(w, said[0]!)) .toMatch(/ caravan has no depot to trade at: build another before it leaves\.$/);
    // Its goods ride with a mule again, none on the ground or lost; the fortress's own is stock again.
    const items = w.readers.of<ItemsReader>('13');
    expect(members().goods).toHaveLength(goods);
    // (A packed good's contents are in their container.)
    for (const id of members().goods) expect([...members().animals, ...members().goods]).toContain(w.game.world.entities.get(id, C.Item)?.containerId);
    expect(w.game.world.entities.get(own, C.Item)!.flags & ItemFlag.AtDepot).toBe(0);
    expect(items.tileOf(own)).toBeGreaterThanOrEqual(0);
    expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot })).toEqual({ ok: false, reason: 'no_depot' });

    const next = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    expect(next).not.toBe(depot);
    w.until(() => reader().activeCaravan()?.state === 'atDepot', TICKS_PER_DAY);
    expect(reader().activeCaravan()).toMatchObject({ state: 'atDepot', depotId: next });
    // The stay goes on: no new one began.
    expect(reader().activeCaravan()!.daysRemaining).toBeLessThanOrEqual(left);
    expect(reader().activeCaravan()!.daysRemaining).toBeGreaterThan(0);
    expect(reader().reputation(reader().activeCaravan()!.civ)).toBe(standing);
    buys(w, next);
  }, 60_000);

  it('goes to a second depot that stands already, and leaves at the end of its stay when there is none, unblamed', () => {
    const { w, depot, reader, breakDown } = atDepot('t1577-second');
    const second = w.build('trade_depot', w.index(60, 20, Z), 'granite');
    breakDown(depot);
    expect(reader().activeCaravan()).toMatchObject({ state: 'toDepot', depotId: second });
    expect(w.events('CaravanWaiting')).toHaveLength(0);
    w.until(() => reader().activeCaravan()?.state === 'atDepot', TICKS_PER_DAY);
    breakDown(second);
    const civ = reader().activeCaravan()!.civ;
    w.until(() => w.events('CaravanDeparted').length > 0, (CARAVAN_STAY_DAYS + 3) * TICKS_PER_DAY);
    expect(w.events('CaravanDeparted')[0]).toMatchObject({ reason: 'completed' });
    expect(reader().reputationLog(civ).filter((e) => e.reason === 'no_depot')).toEqual([]);
  }, 60_000);

  it('an old save, at the depot by its state with the depot long gone, finds the new one', async () => {
    const { w, depot, trade, breakDown } = atDepot('t1577-old');
    breakDown(depot);
    const next = w.build('trade_depot', w.index(45, 8, Z), 'granite');
    // As the old code left it: at a depot whose id names nothing.
    const a = (trade as unknown as { active: { state: string; depotId: EntityId; stayed?: number } }).active;
    a.state = 'atDepot';
    a.depotId = depot;
    delete a.stayed;
    const loaded = (await roundTrip(w.game)).game;
    loaded.step(TICKS_PER_DAY / 2);
    expect(loaded.world.readers.of<TradeReader>('20').activeCaravan()).toMatchObject({ state: 'atDepot', depotId: next });
  }, 60_000);
});

describe('T-1582 raiders sent to wreck the depot a caravan stands at', () => {
  /** A locked hall with the caravan's depot before its gate, and a raid of `size` that cannot get in. */
  function besieged(seed: string) {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
    for (let x = 20; x <= 30; x += 1) {
      for (let y = 20; y <= 30; y += 1) if ((x === 20 || x === 30 || y === 20 || y === 30) && !(x === 25 && y === 20)) w.carve(w.index(x, y, Z), TileKind.Wall);
    }
    w.build('hearth', w.index(25, 27, Z), 'granite');
    const door = w.build('door', w.index(25, 20, Z), 'granite');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toEqual({ ok: true });
    const depot = w.build('trade_depot', w.index(25, 10, Z), 'granite');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    return { w, depot, trade: w.game.world.scheduler.byId('20') as TradeSystem };
  }

  function raid(w: TestWorld, size: number): EntityId[] {
    const { entities } = w.game.world;
    const partyId = entities.create('party');
    entities.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size });
    for (let k = 0; k < size; k += 1) spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(38 + k, 1, Z), 1, false);
    const P = entities.get(partyId, C.Party) as Party;
    P.leaderId = P.members[0] as EntityId;
    return P.members.slice();
  }

  it('its guards go for them and the raiders strike back; what they kill costs the fortress nothing', () => {
    const { w, trade } = besieged('t1582-guards');
    const reader = (): TradeReader => trade.reader();
    const civ = reader().activeCaravan()!.civ;
    const standing = reader().reputation(civ);
    const guards = trade.serialize().activeCaravan!.guards;
    expect(guards.length).toBeGreaterThan(0);
    const raiders = raid(w, 12);
    w.until(() => w.events('AttackResolved').some((e) => guards.includes(e['attackerId'] as EntityId) && raiders.includes(e['defenderId'] as EntityId)), TICKS_PER_DAY);
    const blows = (by: readonly EntityId[], on: readonly EntityId[]) => w.events('AttackResolved').filter((e) => by.includes(e['attackerId'] as EntityId) && on.includes(e['defenderId'] as EntityId)).length;
    expect(blows(guards, raiders)).toBeGreaterThan(0);
    w.until(() => blows(raiders, guards) > 0, 600);
    expect(blows(raiders, guards)).toBeGreaterThan(0);
    w.until(() => reader().activeCaravan() === null, 3 * TICKS_PER_DAY);
    expect(reader().reputation(civ)).toBe(standing);
    expect(reader().isBanned(civ)).toBe(false);
  }, 60_000);

  it('a caravan with no guard left packs up, leaves and says why', () => {
    const { w, depot, trade } = besieged('t1582-none');
    const a = (trade as unknown as { active: { guards: EntityId[]; merchants: EntityId[] } }).active;
    for (const id of a.guards.splice(0)) w.game.world.entities.destroy(id);
    raid(w, 12);
    w.until(() => w.events('CaravanLeaving').length > 0, TICKS_PER_DAY);
    expect(w.events('CaravanLeaving')).toEqual([expect.objectContaining({ reason: 'raiders', depotId: depot })]);
    expect(trade.reader().activeCaravan()?.state).toBe('leave');
    const line = lineOf(w, w.events('CaravanLeaving')[0]!);
    expect(line).toMatch(/^Raiders are at the depot, and the .+ caravan has no guard to stand up to them: it packs up and leaves\.$/);
  }, 60_000);
});
