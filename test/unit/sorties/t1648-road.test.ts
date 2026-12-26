/** T-1648: a raid from the order to the count at the gate, on a hall with every system of the game (27 § The road). */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { PocketResult } from '@core/pocket';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { LOST_DAYS, OVERDUE_DAYS, RUNNER_DAYS_AHEAD, SCOUT_FRESH_DAYS, STRAY_DAYS, tripDays } from '@systems/sorties';
import { checkInvariants } from '../../scenarios/invariants';
import { census, raidHall, type RaidHall } from './raid-hall';

const LONG = 240_000;
const last = (h: RaidHall) => h.reader().sent()[h.reader().sent().length - 1]!;
const state = (h: RaidHall): string => last(h).state;
const until = (h: RaidHall, done: () => boolean, days: number): void => { h.w.until(done, days * TICKS_PER_DAY); expect(done(), `${state(h)} on tick ${h.w.game.tick}`).toBe(true); };
const has = (h: RaidHall, id: EntityId, type: (typeof C)[keyof typeof C]): boolean => h.w.game.world.entities.has(id, type as typeof C.Away);
/** A danger that 18 has warned of, or none. */
const warn = (h: RaidHall, kind: string | null, inDays = 0): void => {
  const threats = h.w.readers.of<{ coming(): unknown[] }>('18') as { coming(): unknown[] };
  threats.coming = () => (kind === null ? [] : [{ kind, arrivalTick: h.w.game.tick + inDays * TICKS_PER_DAY }]);
};

/** What animals of a raid still carry. */
const entitiesAt = (h: RaidHall, ids: readonly EntityId[]): EntityId[] => ids.flatMap((id) => h.w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id));

/** The world holds together, and nothing is in two hands or in the hands of nobody. */
function sound(h: RaidHall): void {
  // Looked at twice in ten days, a soldier at its post seems never to have moved.
  expect(checkInvariants(h.w.game).filter((f) => f.inv !== 'dwarf.frozen-2d')).toEqual([]);
  const { entities } = h.w.game.world;
  for (const id of entities.with(C.Item)) {
    const item = entities.get(id, C.Item)!;
    if (item.carriedBy !== 0) expect(entities.alive(item.carriedBy), `item ${id}`).toBe(true);
  }
  for (const id of entities.with(C.Equipment)) {
    const kit = entities.get(id, C.Equipment)!;
    for (const slot of [kit.weapon, kit.shield, kit.quiver, ...Object.values(kit.armor), ...Object.values(kit.clothing)]) if (slot !== 0) expect(entities.get(slot, C.Item)?.carriedBy).toBe(id);
  }
}

/** The fight's end as it was sealed: the raid keeps it only until the hall has heard. */
function sealed(h: ReturnType<typeof raidHall>): () => PocketResult {
  let end: PocketResult | undefined;
  h.fated((r) => (end = r));
  return () => end as PocketResult;
}

describe('T-1648 a raid of the hall\'s own', () => {
  it('goes, takes the place, sends a runner ahead and comes home, and all of it adds up', () => {
    const h = raidHall({ squad: 'copper', minDays: 3 });
    const end = sealed(h);
    const before = census(h.w);
    const kit = new Map(h.fighters.map((id) => [id, h.w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id)]));
    expect(h.send({ hands: [h.home[0]!], beasts: [...h.mules] })).toBe('ok');
    until(h, () => state(h) === 'away', 2);
    const sent = [...h.fighters, h.home[0]!];
    for (const id of [...sent, ...h.mules]) {
      expect(has(h, id, C.Away)).toBe(true);
      for (const type of [C.Position, C.Body, C.Brain, C.Needs, C.Worker]) expect(has(h, id, type)).toBe(false);
    }
    const { supplies, left, due } = last(h);
    sound(h);
    expect(due).toBe(left! + tripDays(h.days).total * TICKS_PER_DAY);
    expect(census(h.w)).toMatchObject({ dwarves: before.dwarves, animals: before.animals });
    expect(h.w.readers.of<DwarvesReader>('10').population()).toBe(before.dwarves);
    // The hall is not told how the fight went before anybody is home.
    until(h, () => h.w.game.tick >= left! + 2 * TICKS_PER_DAY, 3);
    expect(last(h).told ?? last(h).runner).toBeUndefined();

    until(h, () => last(h).runner !== undefined, 12);
    expect(h.w.game.tick).toBeLessThanOrEqual(due! - RUNNER_DAYS_AHEAD * TICKS_PER_DAY + 1);
    expect(has(h, last(h).runner!.id, C.Position)).toBe(true);
    until(h, () => state(h) === 'home', 4);
    const { told } = last(h);
    expect(told!.outcome).toBe('won');
    expect([...told!.home, ...told!.dead].sort((a, b) => a - b)).toEqual([...sent].sort((a, b) => a - b));
    const after = census(h.w);
    expect(after).toMatchObject({ dwarves: before.dwarves - told!.dead.length, animals: before.animals - (2 - told!.beasts.length) });
    // Each thing that went is home, or is where the sealed end says it was left or used up.
    const lost = new Set(end().things.map((t) => t.id));
    for (const [who, things] of kit) for (const id of things) expect(after.things.has(id), `${who}'s ${id}`).toBe(!lost.has(id));
    const gone = [...before.things].filter(([id]) => !after.things.has(id) && !lost.has(id)).map(([, type]) => type);
    expect(gone.filter((type) => !['easy_meal', 'drink'].includes(type))).toEqual([]);
    expect(supplies).toEqual({ meals: Math.ceil((7 * (2 * h.days + 1)) / 4), drinks: Math.ceil((7 * (2 * h.days + 1) * 2) / 5) });
    // Those who fell there and were carried home lie at the depot, to be buried.
    expect(h.w.events('CreatureDied').filter((e) => told!.dead.includes(e['id'] as EntityId)).map((e) => e['cause'])).toEqual(told!.dead.map(() => 'abroad'));
    expect(h.w.game.world.entities.with(C.Corpse).filter((id) => h.w.game.world.entities.get(id, C.Corpse)!.dwarfName !== null)).toHaveLength(end().bodies.length);
    for (const id of h.w.game.world.entities.with(C.Away)) expect(id).toBe(0);
    sound(h);
    expect(h.reader().holders(h.place)).toEqual([]);
    expect(entitiesAt(h, h.mules)).toEqual([]);
    expect(h.lines.some((l) => l.includes('has left: 7 dwarves and 2 animals'))).toBe(true);
    expect(h.lines.some((l) => l.includes('running ahead of our raid'))).toBe(true);
  }, LONG);

  it('leaves its dead and what they carried where beasts hold the ground', () => {
    // Which visit it is sets the fight's seed: the first in which one falls and they turn for home.
    const unlucky = (visits: number): ReturnType<typeof raidHall> => {
      const h = raidHall({ squad: 'iron3', minDays: 1, home: 9 });
      (h.system().reader().place(h.place) as { visits?: number }).visits = visits;
      return h;
    };
    const visit = Array.from({ length: 12 }, (_, k) => k).find((k) => {
      const h = unlucky(k);
      const end = sealed(h);
      h.send({ turnBack: 'first', hands: [h.home[0]!] });
      until(h, () => end() !== undefined, 4);
      return end().outcome === 'turned_back' && end().dead.length > 0 && end().holders.standing > 0;
    });
    expect(visit).toBeDefined();
    const h = unlucky(visit!);
    const end = sealed(h);
    const before = census(h.w);
    const carried = h.w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13');
    const kit = new Map(h.fighters.map((id) => [id, carried.carriedItems(id)]));
    expect(h.send({ turnBack: 'first', hands: [h.home[0]!] })).toBe('ok');
    until(h, () => state(h) === 'home', 8);
    const { told } = last(h);
    expect(told!.outcome).toBe('turned_back');
    expect(told!.dead.length).toBeGreaterThan(0);
    expect(census(h.w).dwarves).toBe(before.dwarves - told!.dead.length);
    const result = end();
    const lost = new Set(result.things.map((t) => t.id));
    for (const [id, things] of kit) for (const item of things) {
      expect(h.w.game.world.entities.alive(item), `${id}'s ${item}`).toBe(!lost.has(item));
      if (told!.home.includes(id) && !lost.has(item)) expect([id, 0]).toContain(h.w.game.world.entities.get(item, C.Item)?.carriedBy);
    }
    expect(h.w.game.world.entities.with(C.Corpse).filter((id) => h.w.game.world.entities.get(id, C.Corpse)!.dwarfName !== null)).toHaveLength(result.bodies.length);
    // 17 has the hurt among its wounded, and nobody bled on the road.
    const hurt = told!.home.filter((id) => h.w.game.world.entities.get(id, C.Body)!.parts.some((p) => p.wounds.length > 0));
    const { wounded } = h.w.game.world.scheduler.byId('17')!.serialize() as { wounded: EntityId[] };
    for (const id of hurt) expect(wounded).toContain(id);
    for (const id of told!.dead) expect(h.lines.some((l) => l.endsWith(`${h.w.events('CreatureDied').find((e) => e['id'] === id)?.['name'] as string} fell on our raid.`))).toBe(true);
    // The place is held still, and the hall knows by whom.
    expect(h.reader().holders(h.place).length).toBeGreaterThan(0);
    expect(h.reader().seenPlace(h.place)?.known).toBe('scouted');
    sound(h);
  }, LONG);

  it('is overdue, then lost, and a hall whose fighters are gone a month keeps all that is theirs', () => {
    const h = raidHall({ squad: 'iron3', minDays: 9 });
    // Whatever the fight was: all of them fall.
    h.fated((r, input) => ({
      ...r, outcome: 'lost', home: [], left: [], back: [], dead: h.fighters.map((id) => ({ id, cause: 'killed', tile: 1 })),
      things: input.party.rows.filter((row) => row.kind === 'item').map((row) => ({ id: row.id, tile: 1 })),
    }));
    const { entities } = h.w.game.world;
    const before = census(h.w);
    const squad = entities.get(h.squad, C.Squad)!.members.length;
    expect(h.send({ beasts: [h.mules[0]!, h.mules[1]!] })).toBe('ok');
    until(h, () => state(h) === 'away', 2);
    const due = last(h).due!;
    const command = (cmd: Record<string, unknown>): unknown => h.w.game.world.applyCommand(cmd as never);
    expect(command({ type: 'DisbandSquad', squadId: h.squad })).toEqual({ ok: false, reason: 'on_sortie' });
    expect(command({ type: 'SetSquadMembers', squadId: h.squad, members: [] })).toEqual({ ok: false, reason: 'on_sortie' });
    until(h, () => h.w.game.tick >= due + OVERDUE_DAYS * TICKS_PER_DAY, 24);
    h.w.step(1);
    expect(last(h).overdue).toBe(true);
    sound(h);
    expect(entities.get(h.squad, C.Squad)?.members.length).toBe(squad);
    expect(census(h.w).dwarves).toBeGreaterThanOrEqual(before.dwarves);
    // Seven at home or none, the hall counts them all: it has not fallen.
    expect(h.w.readers.of<DwarvesReader>('10').population()).toBe(census(h.w).dwarves);
    until(h, () => h.w.game.tick > due + STRAY_DAYS * TICKS_PER_DAY, 4);
    expect(h.mules.filter((id) => has(h, id, C.Position))).toHaveLength(1);
    until(h, () => state(h) === 'lost', LOST_DAYS);
    expect(h.w.game.tick).toBeGreaterThan(29 * TICKS_PER_DAY);
    for (const id of h.fighters) expect(entities.alive(id)).toBe(false);
    expect(entities.with(C.Away)).toEqual([]);
    expect(h.mules.filter((id) => entities.alive(id))).toHaveLength(1);
    sound(h);
    expect(h.lines.filter((l) => l.includes('Our raid is lost'))).toHaveLength(1);
  }, LONG);

  it('plays on the same from a save made in any state', () => {
    const h = raidHall({ squad: 'copper', minDays: 3 });
    const seen = new Set<string>();
    const phase = (): string => {
      const s = h.system().serialize().sorties?.[0];
      return s === undefined ? 'none' : `${s.state}${s.input === undefined ? '' : s.result === undefined ? ', fighting' : ', sealed'}${s.runner === undefined ? '' : ', runner'}`;
    };
    expect(h.send({ hands: [h.home[0]!], beasts: [...h.mules] })).toBe('ok');
    const check = (ticks: number): void => {
      const twin = roundTrip(h.w.game, { worldMap: h.world }).game;
      expect(twin.hash()).toBe(h.w.game.hash());
      twin.step(ticks);
      h.w.step(ticks);
      expect(twin.hash(), `${phase()} at ${h.w.game.tick}`).toBe(h.w.game.hash());
    };
    let warned = false;
    for (let k = 0; k < 14 * TICKS_PER_DAY && state(h) !== 'home'; k += 1) {
      h.w.step(1);
      const now = phase();
      if (seen.has(now)) continue;
      // Half a day on from the middle of the fight reaches its sealed end; a moment is enough elsewhere.
      if (now.endsWith('fighting')) h.w.step(300);
      check(now.endsWith('fighting') ? 1000 : 60);
      seen.add(now);
      warned ||= now.includes('runner');
    }
    expect([...seen]).toEqual(expect.arrayContaining(['mustering', 'leaving', 'away, fighting', 'away, sealed', 'away, sealed, runner', 'returning, runner', 'home, runner']));
    expect(warned).toBe(true);
  }, LONG);

  it('takes a medic who binds the fallen, a miner who frees what the rock holds, and mules', () => {
    // Which visit it is sets the fight's seed: the first in which one falls and the place is taken for all that.
    for (let visits = 0; visits < 10; visits += 1) {
      const h = raidHall({ squad: 'copper', minDays: 3, home: 9 });
      const [medic, miner] = h.home as [EntityId, EntityId];
      (h.system().reader().place(h.place) as { visits?: number }).visits = visits;
      expect(h.send({ hands: [medic, miner], beasts: [...h.mules] })).toBe('ok');
      until(h, () => h.system().serialize().sorties![0]!.result !== undefined, 3);
      const { input, result } = h.system().serialize().sorties![0]!;
      expect(input!.party.works).toEqual([{ id: medic, work: 'medic' }, { id: miner, work: 'miner' }]);
      expect(input!.party.beasts).toEqual(h.mules.map((id) => ({ id, carries: 30 })));
      const bound = result!.moments.filter((m) => m.kind === 'bound' && m.by === medic);
      if (result!.outcome !== 'won' || bound.length === 0) continue;
      expect(result!.fates.filter((f) => f.bound === true).length).toBeGreaterThan(0);
      // A third of what the rock bears lies loose; the rest is the miner's.
      const held = input!.goods!.filter((g) => g.on === 'rock' && g.what === 'item');
      const taken = (good: string | undefined, material: string | undefined): number => result!.takings.find((t) => t.good === good && t.material === material)?.count ?? 0;
      expect(held.length).toBeGreaterThan(0);
      expect(held.some((g) => taken(g.good, g.material) > Math.ceil(g.count / 3))).toBe(true);
      return;
    }
    expect.fail('no medic bound anybody in ten raids');
  }, LONG);

  it('waits in the hills while a foe is at the gate, and is called off by one', () => {
    const h = raidHall({ minDays: 1 });
    expect(h.send()).toBe('ok');
    until(h, () => state(h) === 'mustering' && h.w.game.tick % 20 === 0, 1);
    warn(h, 'raid');
    until(h, () => state(h) === 'cancelled', 1);
    expect(h.w.events('SortieCancelled').map((e) => e['why'])).toEqual(['threat']);
    expect(h.send()).toBe('threat_near');
    warn(h, null);
    expect(h.send()).toBe('ok');
    until(h, () => state(h) === 'away', 2);
    warn(h, 'siege');
    until(h, () => state(h) === 'waiting', 8);
    h.w.step(600);
    expect(state(h)).toBe('waiting');
    // One that is a day off yet does not keep them out: the hall wants them at home for it.
    warn(h, 'siege', 1);
    until(h, () => state(h) === 'home', 2);
    expect(h.w.events('SortieWaiting')).toHaveLength(1);
    // The ravens know of a battle before the hall does.
    warn(h, null);
    const animals = h.w.readers.of<{ heralded(now: number): boolean }>('08') as { heralded(now: number): boolean };
    animals.heralded = () => true;
    // Beside whoever is hurt from the cave.
    expect(h.reader().check(h.order()).refusals).toContainEqual(expect.objectContaining({ reason: 'threat_near', kind: 'omen' }));
  }, LONG);

  it('gives nobody who is away anything of the stock at home, dead or alive', () => {
    const h = raidHall({ squad: 'copper', minDays: 1 });
    const { entities } = h.w.game.world;
    // One falls and is left there.
    h.fated((r, input) => {
      const people = input.party.rows.filter((row) => row.components[C.Body.name] !== undefined && row.components[C.Attributes.name] !== undefined).map((row) => row.id);
      return { ...r, outcome: 'won', home: people.slice(1), left: people.slice(0, 1).map((id) => ({ id, tile: 1 })), dead: [], bodies: [], taken: [], back: input.party.rows.filter((row) => row.id !== people[0]), holders: { ...r.holders, came: 1, standing: 0 } };
    });
    expect(h.send({ hands: [h.home[0]!] })).toBe('ok');
    until(h, () => state(h) === 'away', 2);
    const away = entities.with(C.Away);
    const had = away.map((id) => entitiesAt(h, [id]));
    const kit = ['short_sword', 'mail_shirt', 'helm', 'greaves', 'shield'].flatMap((type) => away.map((_, k) => h.w.spawnItem(type, 'steel', h.w.index(30 + (k % 8), 30, 0 + h.w.map.zOf(h.w.game.world.services.movement!.tileOf(h.home[1]!))), 1, 3)));
    h.w.step(2);
    expect(away.map((id) => entitiesAt(h, [id]))).toEqual(had);
    for (const id of kit) expect(away).not.toContain(entities.get(id, C.Item)?.carriedBy);
    until(h, () => state(h) === 'home', 6);
    expect(last(h).told!.dead).toHaveLength(1);
    h.w.step(2);
    sound(h);
  }, LONG);

  it('lets nobody at home have killed whoever dies of what he brought back', () => {
    const h = raidHall({ minDays: 1 });
    // A sparring partner struck him last.
    const { lastAttacker } = h.w.game.world.scheduler.byId('17') as unknown as { lastAttacker: Map<EntityId, EntityId> };
    lastAttacker.set(h.fighters[0]!, h.fighters[1]!);
    expect(h.send()).toBe('ok');
    until(h, () => state(h) === 'home', 10);
    expect(lastAttacker.get(h.fighters[0]!)).toBeUndefined();
  }, LONG);

  it('makes a place scouted when one goes to look', () => {
    const h = raidHall({ minDays: 1 });
    const scout = h.home[1]!;
    const names = [scout, h.home[2]!].map((id) => h.w.game.world.entities.get(id, C.Creature)!.name);
    expect(h.send({ way: 'scout', squads: [], members: [scout, h.home[2]!] })).toBe('ok');
    until(h, () => state(h) === 'home', 6);
    expect(last(h).told).toMatchObject({ outcome: 'looked', home: [scout, h.home[2]!], dead: [] });
    const seen = h.reader().seenPlace(h.place)!;
    expect(seen.known).toBe('scouted');
    expect(seen.holders).toEqual(h.reader().holders(h.place));
    expect(SCOUT_FRESH_DAYS).toBeGreaterThan(seen.scoutedDays!);
    expect(h.lines.some((l) => l.includes(`${names[0]} and ${names[1]} have gone to look at`))).toBe(true);
    expect(h.lines.some((l) => l.includes('Our scouts have seen'))).toBe(true);
  }, LONG);
});
