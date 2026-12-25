/**
 * T-1607: a missile of the hall's gone astray into a caravan is a mishap and no attack (20 § Movement step 5,
 * 16 § Ranged resolution); a caravan is robbed only by a kill order.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import { REP_STRAY_HIT, REP_STRAY_KILL, type TradeSystem } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  const world = w.game.world;
  return { world, registry: world.registry, rng: world.rngFor('16'), readers: world.readers, register: world.registrations, tick: w.tick,
    emit: (event: GameEvent) => world.emit(event), terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn };
}

function lineOf(w: TestWorld, event: GameEvent): string | undefined {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}

/** A caravan at its depot, a marksdwarf of an active squad to its west and a bear on the far side of a merchant. */
function atDepot(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY, surfaceWildlife: 'none' });
  w.build('trade_depot', w.index(45, 8, Z), 'granite');
  w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
  const world = w.game.world;
  const trade = world.scheduler.byId('20') as TradeSystem;
  const caravan = trade.serialize().activeCaravan!;
  const merchant = caravan.merchants[0]!;
  const p = world.entities.get(merchant, C.Position)!;
  const archer = w.spawnDwarf({ at: w.index(p.x - 5, p.y, Z), name: 'Ivar Mossdelve' });
  const item = (id: string, n?: number) => world.services.spawn.item(w.game.registry.table('items').index(id), w.game.registry.table('materials').index('iron'), w.index(p.x - 5, p.y, Z), n);
  const weapon = item('crossbow');
  const quiver = item('bolt', 100);
  for (const id of [weapon, quiver]) world.services.items!.attachToCarrier(id, archer);
  world.entities.add(archer, C.Equipment, { ...world.entities.get(archer, C.Equipment)!, weapon, quiver });
  expect(world.applyCommand({ type: 'CreateSquad', name: 'Bolts' }).ok).toBe(true);
  const squadId = world.entities.with(C.Squad)[0]!;
  expect(world.applyCommand({ type: 'SetSquadMembers', squadId, members: [archer] }).ok).toBe(true);
  expect(world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' }).ok).toBe(true);
  const target = (id: EntityId): EntityId => world.services.combat!.targetOf(id);
  const struck = (attackerId: EntityId, defenderId: EntityId, aimedAt?: EntityId): void => world.emit({
    type: 'AttackResolved', attackerId, defenderId, targetId: defenderId, part: 'torso', damageType: 'pierce', amount: 1, outcome: 'hit', ...(aimedAt === undefined ? {} : { aimedAt }) });
  const state = () => trade.serialize().activeCaravan;
  return { w, world, trade, caravan, merchant, archer, squadId, target, struck, state, p };
}

describe('T-1607 a bolt gone astray into a caravan', () => {
  it('hits a merchant behind whom a beast stands, and starts no fight: it is told, and costs a little standing', () => {
    const { w, world, trade, caravan, merchant, archer, target, state, p } = atDepot('t1607-bear');
    const bear = w.spawnCreature('bear', w.index(p.x + 5, p.y, Z), 'wild');
    const before = trade.reader().reputation(caravan.civ);
    let shots = 0;
    while (w.events('CaravanHitAstray').length === 0 && shots < 80) {
      // The bear, the archer and the merchant hold their places between two shots.
      w.movement.teleport(bear, w.index(p.x + 5, p.y, Z));
      w.movement.teleport(archer, w.index(p.x - 5, p.y, Z));
      w.movement.teleport(merchant, w.index(p.x, p.y, Z));
      if (!world.entities.alive(bear)) break;
      world.services.combat!.fireAt(archer, bear);
      shots += 1;
      w.step(5);
    }
    const [hit] = w.events('CaravanHitAstray');
    expect(hit).toMatchObject({ civ: caravan.civ, shooterId: archer, missile: 'bolt' });
    expect(lineOf(w, hit!)).toMatch(/^Ivar's bolt went astray and hit a Hillfolk (merchant|guard)\.$/);
    expect(trade.reader().reputation(caravan.civ)).toBe(before + REP_STRAY_HIT);
    const bearer = w.spawnCreature('wildwood_bearer', w.index(10, 60, Z), 'trader:wildwood');
    expect(lineOf(w, { ...hit!, id: bearer })).toBe("Ivar's bolt went astray and hit a Wildwood bearer.");
    w.game.world.entities.destroy(bear);
    // Long enough for a guard to strike back, and before the wounded can bleed to death.
    w.step(50);
    expect(w.events('CaravanAttacked')).toHaveLength(0);
    expect(w.events('CaravanLost')).toHaveLength(0);
    expect(state()?.state).toBe('atDepot');
    for (const guard of caravan.guards) expect(target(guard)).toBe(0);
    expect([...caravan.merchants, ...caravan.guards]).not.toContain(target(archer));
  });

  it('a member who dies of one is mourned, with no ban, and the caravan takes its goods home', () => {
    const { w, trade, caravan, merchant, archer, struck, state } = atDepot('t1607-dies');
    const stranger = w.spawnCreature('deer', w.index(10, 40, Z), 'wild');
    const before = trade.reader().reputation(caravan.civ);
    struck(archer, merchant, stranger);
    struck(archer, merchant, stranger);
    w.step(1);
    expect(killCreature(context(w), merchant, 'killed', archer)).toBe(true);
    w.step(2);
    expect(trade.reader().reputation(caravan.civ)).toBe(before + REP_STRAY_HIT + REP_STRAY_KILL);
    expect(trade.reader().isBanned(caravan.civ)).toBe(false);
    expect(state()?.state).toBe('leave');
    expect(lineOf(w, w.events('CaravanLeaving')[0]!)).toBe('A merchant of the Hillfolk caravan has died of a shot gone astray: it packs up its goods and goes home.');
    w.until(() => w.events('CaravanDeparted').length > 0, 3 * TICKS_PER_DAY);
    expect(w.events('CaravanLost')).toHaveLength(0);
    for (const id of caravan.goods) expect(w.game.world.entities.alive(id)).toBe(false);
  });

  it('a squad sent to kill one robs the caravan as ever: the guards fight, and it is banned', () => {
    const { w, world, trade, caravan, merchant, archer, squadId, struck, state } = atDepot('t1607-robbed');
    expect(world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: merchant } }).ok).toBe(true);
    w.until(() => w.events('CaravanAttacked').length > 0, 2000);
    expect(state()?.state).toBe('leave');
    // Aimed at one of them, it is an attack whomever of them it hits.
    struck(archer, caravan.guards[0]!, merchant);
    w.step(1);
    expect(w.events('CaravanHitAstray')).toHaveLength(0);
    expect(caravan.guards.some((g) => world.services.combat!.targetOf(g) === archer)).toBe(true);
    if (world.entities.alive(merchant)) killCreature(context(w), merchant, 'killed', archer);
    w.step(2);
    expect(w.events('CaravanLost')).toHaveLength(1);
    expect(trade.reader().isBanned(caravan.civ)).toBe(true);
  });

  it('a soldier lets go of a caravan\'s guard the squad was not sent to kill, but not of one that goes for the squad', () => {
    const { w, world, caravan, archer, target } = atDepot('t1607-lets-go');
    const guard = caravan.guards[0]!;
    world.services.combat!.setTarget(archer, guard);
    w.step(1);
    expect(target(archer)).toBe(0);
    world.services.combat!.setTarget(guard, archer);
    world.services.combat!.setTarget(archer, guard);
    w.step(1);
    expect(target(archer)).toBe(guard);
  });

  it('a guard\'s own stray arrow gives no soldier off duty a foe', () => {
    const { w, world, caravan, archer, squadId, target, struck } = atDepot('t1607-guard-stray');
    expect(world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'off' }).ok).toBe(true);
    const guard = caravan.guards[0]!;
    const at = world.entities.get(guard, C.Position)!;
    w.movement.teleport(archer, w.index(at.x - 1, at.y, Z));
    const raider = w.spawnCreature('gloam_warrior', w.index(10, 60, Z), 'hostile:gloam');
    struck(guard, archer, raider);
    w.step(20);
    expect(target(archer)).toBe(0);
    expect(w.events('CaravanAttacked')).toHaveLength(0);
  });

  it('a firebloom at a raider that catches a merchant is no attack either', () => {
    const { w, world, caravan, merchant, archer, state } = atDepot('t1607-bloom');
    const magic = world.scheduler.byId('25') as unknown as { addBloom(b: { tile: number; at: number; casterId: EntityId; raw: number }): void };
    magic.addBloom({ tile: w.movement.tileOf(merchant), at: w.tick + 1, casterId: archer, raw: 1 });
    w.step(3);
    expect(w.events('AttackResolved').some((e) => e['defenderId'] === merchant)).toBe(true);
    expect(w.events('CaravanAttacked')).toHaveLength(0);
    expect(state()?.state).toBe('atDepot');
    expect(caravan.goods.some((id) => ((world.entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant) !== 0)).toBe(true);
  });

  it('startles the hall\'s own musk oxen into their ring, which turns on nobody for it', () => {
    const { w, archer, struck, target } = atDepot('t1607-ring');
    const oxen = [0, 1, 2].map((d) => w.spawnTame('musk_ox', w.index(20 + d, 40, Z)));
    w.movement.teleport(archer, w.index(18, 40, Z));
    const raider = w.spawnCreature('gloam_warrior', w.index(60, 60, Z), 'hostile:gloam');
    w.game.world.entities.destroy(raider);
    struck(archer, oxen[0]!, raider);
    w.step(2);
    expect(w.events('HerdMoved')[0]).toMatchObject({ how: 'ring' });
    w.step(60);
    for (const ox of oxen) expect(target(ox)).toBe(0);
  });
});
