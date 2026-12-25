/** T-1604: who lies unconscious does not leave the map, and a party does not wait for it for ever (08 § Wild behavior, `leave`; 18 § Party AI, Left behind; 20 § Movement, step 4). */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { RETREAT_GIVE_UP_DAYS } from '@systems/threats/constants';
import { CARAVAN_LEAVE_DAYS, type TradeSystem } from '@systems/trade';
import { Strings } from '@ui/strings';
import { raidEndedText } from '@ui/raid-lines';
import { TestWorld } from '../scenarios/test-world';
import { beastComes, beastHall } from '../scenarios/beast-arena';

const GIVE_UP = RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY;

/** Knocked out for `ticks`, by a stun: 17 wakes it. */
function fell(w: TestWorld, id: EntityId, ticks: number): void {
  w.game.world.emit({ type: 'CreatureStunned', id, until: w.tick + ticks });
  w.step(1);
  expect(w.game.world.entities.get(id, C.Body)?.conscious).toBe(false);
}

function tile(w: TestWorld, id: EntityId): number {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.index(p.x, p.y, p.z);
}

describe('T-1604 a wild animal knocked out on its way off the map', () => {
  const world = (): TestWorld => new TestWorld({ seed: 't1604-wild', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

  it.each([['wolf', 0], ['wolf', 5], ['crag_eagle', 0]] as const)('a %s %i tiles from the edge lies there, and leaves when it wakes', (species, x) => {
    const w = world();
    const id = w.spawnCreature(species, w.index(x, 20, Z), 'wild');
    const e = w.game.world.entities;
    fell(w, id, 400);
    e.add(id, C.Wild, { ...e.get(id, C.Wild)!, state: 'leave', lastThinkTick: -100 });
    const at = tile(w, id);
    w.step(390);
    expect(e.alive(id)).toBe(true);
    expect(tile(w, id)).toBe(at);
    expect(w.events('AnimalLeft')).toHaveLength(0);
    w.until(() => !e.alive(id), 400);
    expect(w.events('AnimalLeft').filter((ev) => ev['id'] === id)).toHaveLength(1);
  });

  it('one killed where it lies is a kill, with its body', () => {
    const w = world();
    const id = w.spawnCreature('wolf', w.index(0, 20, Z), 'wild');
    const e = w.game.world.entities;
    fell(w, id, 400);
    e.add(id, C.Wild, { ...e.get(id, C.Wild)!, state: 'leave', lastThinkTick: -100 });
    w.step(50);
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: e.get(id, C.Body)!.parts[1]!.maxHp * 2 });
    w.step(5);
    expect(w.events('CreatureDied').filter((ev) => ev['id'] === id)).toHaveLength(1);
    expect(w.events('AnimalLeft')).toHaveLength(0);
    expect(e.with(C.Corpse)).toHaveLength(1);
  });
});

/** A party on its way home: a member for each `x`, on row `y`. */
function party(purpose: 'raid' | 'thief', xs: readonly number[], y: number) {
  const w = new TestWorld({ seed: 't1604-party', world: 'flat-test', embark: 'none' });
  const e = w.game.world.entities;
  const partyId = e.create('party');
  e.add(partyId, C.Party, { civ: 'gloam', purpose, members: [], leaderId: 0, state: 'retreat', outcome: 'repelled',
    goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: xs.length });
  const members = xs.map((x) => spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId,
    purpose === 'thief' ? 'gloam_snatcher' : 'gloam_warrior', purpose === 'thief' ? 'thief' : 'warriors', w.index(x, y, Z), 1, false));
  const P = (): Party => e.get(partyId, C.Party)!;
  const ends = () => w.events('RaidEnded').filter((ev) => ev['partyId'] === partyId);
  return { w, e, partyId, members, P, ends };
}

describe('T-1604 a raider unconscious at the edge', () => {
  it('stays; the raid ends without it after its two days, and it goes home alone when it wakes', () => {
    const { w, e, partyId, members, P, ends } = party('raid', [12, 20], 0);
    const [down, up] = members as [EntityId, EntityId];
    // Both stand on the edge: the one awake is gone at once.
    w.game.world.emit({ type: 'CreatureStunned', id: down, until: w.tick + 3 * TICKS_PER_DAY });
    e.get(down, C.Body)!.conscious = false;
    w.step(60);
    expect(e.alive(up)).toBe(false);
    expect(e.alive(down)).toBe(true);
    expect(P().state).toBe('retreat');
    expect(ends()).toHaveLength(0);
    w.until(() => ends().length > 0, GIVE_UP + 60);
    expect(ends()[0]!['outcome']).toBe('repelled');
    expect(P().state).toBe('gone');
    expect(raidEndedText(new Strings(), w.game.registry, w.readers, partyId, 'repelled')?.text)
      .toBe('The goblin raid was driven off: 1 raider fled, 1 left behind unconscious.');
    expect(e.alive(down)).toBe(true);
    // A load plays on as the unbroken game, while it lies and after.
    const loaded = roundTrip(w.game).game;
    w.step(300);
    loaded.step(300);
    expect(loaded.hash()).toBe(w.hash());
    w.until(() => !e.alive(down), 2 * TICKS_PER_DAY);
    expect(w.events('CreatureConscious').some((ev) => ev['id'] === down)).toBe(true);
    expect(e.with(C.Item).filter((id) => e.get(id, C.Item)?.carriedBy === down)).toEqual([]);
    expect(ends()).toHaveLength(1);
  }, 60_000);

  it('the last raider of all, alone and inland, ends its raid too, and has two days of its own once it wakes', () => {
    const { w, e, members, ends } = party('raid', [30], 30);
    const down = members[0]!;
    fell(w, down, 3 * TICKS_PER_DAY);
    w.until(() => ends().length > 0, GIVE_UP + 60);
    // Nobody died and nobody got away.
    expect(ends()[0]!['outcome']).toBe('repelled');
    w.until(() => e.get(down, C.Body)?.conscious === true, 2 * TICKS_PER_DAY);
    // Walled in, it is gone two days after it woke, not at once.
    const at = w.map.unpack(tile(w, down));
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) if (dx !== 0 || dy !== 0) w.build('wall', w.index(at.x + dx, at.y + dy, Z), 'granite');
    w.step(GIVE_UP - 50);
    expect(e.alive(down)).toBe(true);
    w.step(100);
    expect(e.alive(down)).toBe(false);
  }, 60_000);

  it('a thief left behind lets go of what it took: no theft', () => {
    const { w, e, partyId, members, P, ends } = party('thief', [12], 12);
    const thief = members[0]!;
    const ring = w.spawnItem('ring', 'gold', w.index(12, 12, Z));
    w.game.world.services.items!.attachToCarrier(ring, thief);
    P().loot = [ring];
    fell(w, thief, 4 * TICKS_PER_DAY);
    w.until(() => ends().length > 0, GIVE_UP + 60);
    expect(w.events('ThiefEscaped')).toHaveLength(0);
    expect(e.get(ring, C.Item)?.carriedBy).toBe(0);
    expect(tile(w, ring)).toBe(w.index(12, 12, Z));
    expect(raidEndedText(new Strings(), w.game.registry, w.readers, partyId, 'repelled')?.text).toBe('The thief lies unconscious, and has taken nothing away.');
  });

  it('a caged member is not taken out of its cage when the party\'s two days are up', () => {
    const { w, e, members, ends } = party('raid', [12, 20], 12);
    const [caged, down] = members as [EntityId, EntityId];
    const cage = w.spawnItem('cage', 'iron', w.index(12, 12, Z));
    e.add(caged, C.Creature, { ...e.get(caged, C.Creature)!, cagedIn: cage });
    w.spatial.remove(caged, tile(w, caged));
    e.remove(caged, C.Position);
    fell(w, down, 3 * TICKS_PER_DAY);
    w.until(() => ends().length > 0, GIVE_UP + 60);
    expect(e.alive(caged)).toBe(true);
    expect(e.alive(down)).toBe(true);
  });
});

describe('T-1604 a great beast unconscious on its way home', () => {
  it('lies longer than two days, its visit goes on, and it is gone once it wakes', () => {
    const { w } = beastHall({ seed: 't1604-beast', yard: 30 });
    const beast = beastComes(w, 'hill_giant');
    const e = w.game.world.entities;
    w.game.world.services.movement!.teleport(beast.id, w.index(12, 12, Z));
    beast.party().beast!.leaving = 'driven_off';
    beast.party().state = 'retreat';
    beast.party().stateSince = w.tick;
    fell(w, beast.id, GIVE_UP + 200);
    w.step(GIVE_UP + 150);
    expect(e.alive(beast.id)).toBe(true);
    expect(w.events('BeastLeft')).toHaveLength(0);
    w.until(() => !e.alive(beast.id), GIVE_UP + 200);
    expect(w.events('BeastLeft')).toHaveLength(1);
  }, 60_000);
});

describe('T-1604 a caravan with its people down', () => {
  it('waits while nobody is awake, and goes with everyone once one is', () => {
    const w = new TestWorld({ seed: 't1604-caravan', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    w.build('trade_depot', w.index(45, 8, Z), 'granite');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    const caravan = trade.serialize().activeCaravan!;
    const all = [...caravan.merchants, ...caravan.guards, ...caravan.animals];
    const wild = w.spawnCreature('wolf', w.index(60, 60, Z), 'wild');
    w.game.world.emit({ type: 'AttackResolved', attackerId: wild, defenderId: caravan.merchants[0]!, part: 'torso', damageType: 'pierce', amount: 1, outcome: 'hit' });
    const until = w.tick + (CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY;
    for (const id of all) w.game.world.emit({ type: 'CreatureStunned', id, until: id === all[0] ? until : until + 5 * TICKS_PER_DAY });
    w.step(2);
    const where = all.map((id) => tile(w, id));
    w.step((CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY - 20);
    expect(w.events('CaravanDeparted')).toHaveLength(0);
    expect(all.map((id) => tile(w, id))).toEqual(where);
    w.until(() => w.events('CaravanDeparted').length > 0, (CARAVAN_LEAVE_DAYS + 1) * TICKS_PER_DAY);
    expect(all.some((id) => w.game.world.entities.alive(id))).toBe(false);
  }, 60_000);
});
