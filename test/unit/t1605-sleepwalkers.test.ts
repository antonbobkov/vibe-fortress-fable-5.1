/** T-1605: who lies unconscious walks nowhere, whoever sent it (22 § Movement helper), and a caravan does not wait for its own for ever (20 § Movement, step 4). */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { ANIMAL_WAIT_TICKS, KENNEL_WORKSHOP, TRAIN_TICKS, trainKey } from '@systems/animals';
import type { JobsReader } from '@systems/jobs';
import { CARAVAN_GIVE_UP_DAYS, CARAVAN_LEAVE_DAYS, type TradeSystem } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../scenarios/test-world';

/** Knocked out for `ticks`, by a stun: 17 wakes it. */
function fell(w: TestWorld, ids: readonly EntityId[], ticks: number): void {
  for (const id of ids) w.game.world.emit({ type: 'CreatureStunned', id, until: w.tick + ticks });
  w.step(1);
  for (const id of ids) expect(w.game.world.entities.get(id, C.Body)?.conscious).toBe(false);
}
const tile = (w: TestWorld, id: EntityId): TileIndex => w.movement.tileOf(id);
const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function lineOf(w: TestWorld, event: GameEvent): string | undefined {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}

describe('T-1605 a tame animal knocked out', () => {
  it('on its way to its pasture lies where it fell, and goes on when it wakes; it still falls and can be moved', () => {
    const w = flat('t1605-tame');
    const cow = w.spawnTame('cow', w.index(10, 20, Z));
    const pasture = [0, 1, 2, 3].map((d) => w.index(40 + d, 20, Z));
    for (const t of pasture) w.map.setFlag(t, TileFlag.Grass, true);
    const zoneId = w.zone('pasture', pasture);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: cow, zoneId }).ok).toBe(true);
    w.until(() => w.map.xOf(tile(w, cow)) >= 15, 1000);
    fell(w, [cow], 500);
    const at = tile(w, cow);
    w.step(480);
    expect(tile(w, cow)).toBe(at);
    // Not a step of its own: lifted, or with the floor gone from under it.
    const hole = w.index(20, 24, Z);
    expect(w.movement.teleport(cow, hole)).toBe(true);
    w.carve(w.index(20, 24, Z - 1), TileKind.Floor, w.game.registry.table('materials').index('granite'));
    w.carve(hole, TileKind.Open, 0);
    w.movement.fall(cow, { tick: w.tick, emit: (e) => w.game.world.emit(e) });
    expect(w.map.zOf(tile(w, cow))).toBe(Z - 1);
    w.movement.teleport(cow, at);
    w.until(() => pasture.includes(tile(w, cow)), 3000);
    expect(pasture).toContain(tile(w, cow));
  });

  it('is waited for at the kennel no longer than any that cannot come, and trained once it wakes', () => {
    const w = flat('t1605-kennel');
    w.build(KENNEL_WORKSHOP, w.index(9, 9, Z), 'oak');
    const trainer = w.spawnDwarf({ at: w.index(10, 13, Z), skills: { animal_training: 20 } });
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(trainer, need, 0);
    const dog = w.spawnTame('dog', w.index(26, 10, Z));
    w.step(2);
    fell(w, [dog], TRAIN_TICKS + ANIMAL_WAIT_TICKS + 1200);
    const at = tile(w, dog);
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' }).ok).toBe(true);
    const blocked = (): GameEvent[] => w.events('JobBlocked').filter((e) => e['reason'] === 'animal_away');
    w.until(() => blocked().length > 0, TRAIN_TICKS + ANIMAL_WAIT_TICKS + 500);
    w.step(400);
    expect(blocked()).toHaveLength(1);
    expect(w.readers.of<JobsReader>('11').byKey(trainKey(dog))?.state).toBe('blocked');
    expect(tile(w, dog)).toBe(at);
    w.until(() => w.events('AnimalTrained').length > 0, 3000);
    expect(w.events('AnimalTrained')).toHaveLength(1);
  });
});

describe('T-1605 a stampede', () => {
  it('runs on without the one that falls, which is not trodden on by its own and does not run on when it wakes', () => {
    const w = flat('t1605-stampede');
    w.until((t) => t.readers.calendar.hour === 12, 2 * TICKS_PER_DAY);
    const oxen = ([[30, 20], [31, 20], [29, 20], [31, 19]] as const).map(([x, y]) => w.spawnTame('aurochs', w.index(x, y, Z)));
    const [struck, falls] = oxen as [EntityId, EntityId];
    const wolf = w.spawnCreature('wolf', w.index(22, 20, Z), 'wild');
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('08'));
    w.animals.handle({ type: 'AttackResolved', targetId: struck, defenderId: struck, attackerId: wolf, outcome: 'hit', amount: 1 } as never, ctx);
    w.game.world.entities.destroy(wolf);
    w.until(() => w.map.xOf(tile(w, falls)) >= 34, 400);
    expect(w.events('HerdMoved')).toMatchObject([{ how: 'run', count: 4 }]);
    fell(w, [falls], 600);
    const at = tile(w, falls);
    w.until(() => w.map.xOf(tile(w, struck)) >= 44, 400);
    expect(w.map.xOf(tile(w, struck))).toBeGreaterThanOrEqual(44);
    expect(tile(w, falls)).toBe(at);
    expect(w.movement.walkTarget(falls)).toBe(-1);
    expect(w.events('DamageDealt').filter((e) => e['defenderId'] === falls)).toEqual([]);
  });
});

/** A caravan some way into its walk to the depot. */
function onTheWay(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  w.build('trade_depot', w.index(45, 8, Z), 'granite');
  w.until(() => w.events('CaravanArrived').length > 0, 20 * TICKS_PER_DAY);
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const caravan = trade.serialize().activeCaravan!;
  expect(caravan.state).toBe('toDepot');
  w.step(20);
  const members = [...caravan.merchants, ...caravan.guards, ...caravan.animals];
  return { w, trade, caravan, members, now: () => trade.serialize().activeCaravan };
}

describe('T-1605 a caravan on its way in', () => {
  it('waits for a pack beast and a guard who lie unconscious, and unloads when they have come', () => {
    const { w, caravan, members } = onTheWay('t1605-wait');
    const down = [caravan.animals[0]!, caravan.guards[0]!];
    const from = tile(w, caravan.merchants[0]!);
    fell(w, down, TICKS_PER_DAY);
    const at = down.map((id) => tile(w, id));
    w.step(TICKS_PER_DAY - 20);
    expect(down.map((id) => tile(w, id))).toEqual(at);
    expect(tile(w, caravan.merchants[0]!)).not.toBe(from);
    expect(w.events('CaravanAtDepot')).toHaveLength(0);
    w.until(() => w.events('CaravanAtDepot').length > 0, TICKS_PER_DAY);
    expect(w.events('CaravanAtDepot')).toHaveLength(1);
    expect(members.map((id) => tile(w, id))).toEqual(members.map((id) => caravan.destinations[id]));
  }, 60_000);

  it('turns back with everyone when one does not get up, and says so', () => {
    const { w, caravan, members, now } = onTheWay('t1605-back');
    fell(w, [caravan.animals[0]!], 20 * TICKS_PER_DAY);
    w.until(() => w.events('CaravanLeaving').length > 0, (CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY);
    const [said] = w.events('CaravanLeaving');
    expect(said).toMatchObject({ reason: 'downed' });
    expect(lineOf(w, said!)).toMatch(/^One of the .* caravan lies unconscious and does not get up: it turns back with its goods\.$/);
    expect(now()?.state).toBe('leave');
    w.until(() => now() === null, (CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY);
    expect(members.some((id) => w.game.world.entities.alive(id))).toBe(false);
    expect(w.events('CaravanDeparted')).toMatchObject([{ reason: 'completed' }]);
  }, 60_000);

  it('with nobody awake for days is over: all of it goes home, nothing is the fortress\'s, and the next can come', () => {
    const { w, trade, caravan, members, now } = onTheWay('t1605-over');
    const e = w.game.world.entities;
    const before = trade.reader().reputation(caravan.civ);
    fell(w, members, 30 * TICKS_PER_DAY);
    const at = members.map((id) => tile(w, id));
    w.step(CARAVAN_GIVE_UP_DAYS * TICKS_PER_DAY - 10);
    expect(members.map((id) => tile(w, id))).toEqual(at);
    expect(w.events('CaravanDeparted')).toHaveLength(0);
    // A load plays on as the unbroken game, its clock with it (past midnight, when a load brings back the wild animals this arena leaves out).
    const loaded = roundTrip(w.game).game;
    w.step(60);
    loaded.step(60);
    expect(loaded.hash()).toBe(w.hash());
    const [over] = w.events('CaravanDeparted');
    expect(over).toMatchObject({ reason: 'given_up', civ: caravan.civ });
    expect(lineOf(w, over!)).toMatch(/^Nobody of the .* caravan has woken for days: its own people came and took it home, with its beasts and what goods it had left\.$/);
    expect(now()).toBeNull();
    expect([...members, ...caravan.goods, caravan.partyId].filter((id) => e.alive(id))).toEqual([]);
    expect(e.with(C.Item).filter((id) => ((e.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant) !== 0)).toEqual([]);
    expect(trade.reader().reputation(caravan.civ)).toBe(before);
  }, 60_000);

  it('robbed of its merchant by the fortress first, it is blamed as ever, and is over all the same', () => {
    const { w, trade, caravan, members, now } = onTheWay('t1605-blame');
    const before = trade.reader().reputation(caravan.civ);
    const dwarf = w.spawnDwarf({ at: w.index(60, 60, Z) });
    fell(w, members, 30 * TICKS_PER_DAY);
    const victim = caravan.merchants[0]!;
    const body = w.game.world.entities.get(victim, C.Body)!;
    w.game.world.emit({ type: 'DamageDealt', defenderId: victim, attackerId: dwarf, part: 'torso', damageType: 'blunt', amount: body.parts[1]!.maxHp * 2 });
    w.step(5);
    expect(w.game.world.entities.alive(victim)).toBe(false);
    expect(trade.reader().reputation(caravan.civ)).toBeLessThan(before - 40);
    expect(trade.reader().isBanned(caravan.civ)).toBe(true);
    w.until(() => now() === null, (CARAVAN_GIVE_UP_DAYS + 1) * TICKS_PER_DAY);
    expect(w.events('CaravanDeparted')).toMatchObject([{ reason: 'given_up' }]);
    expect(caravan.goods.filter((id) => w.game.world.entities.alive(id))).toEqual([]);
  }, 60_000);
});
