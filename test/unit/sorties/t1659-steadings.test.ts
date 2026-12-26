/** T-1659: the settlements of the two trading peoples (27 § The settlement; 20 § Reputation effects, a settlement robbed). */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { talePlace, toPlace } from '@app/tale-place';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { PocketTaking } from '@core/pocket';
import { RngStream } from '@core/rng';
import type { EntityId } from '@core/types';
import { yearOf } from '@core/calendar';
import { SETTLEMENT_HOLD_DAYS } from '@systems/sorties/constants';
import { goodWorth } from '@systems/sorties';
import { steadingGround } from '@systems/sorties/ground-steading';
import { writeTale } from '@systems/sorties/tale';
import { SETTLEMENT_REP, skipCaravan, type TradeReader, type TradeSystem } from '@systems/trade';
import { grudgeText } from '@ui/sorties/grudge-words';
import { placeBare, placeEmpty } from '@ui/place-lines';
import { answerLines } from '@ui/sorties/send-words';
import { sortieParty } from '../../scenarios/sortie-caves';
import { sortieOnSteading } from '../../scenarios/sortie-steading';
import { registry } from '../ui/ui-fixture';
import { campHall, type CampHall } from './camp-hall';

const LONG = 300_000;
const CHEESE: PocketTaking[] = [{ what: 'item', good: 'cheese', material: 'cheese', count: 20 }];
const trade = (h: CampHall): TradeReader => h.w.readers.of<TradeReader>('20');
const system = (h: CampHall): TradeSystem => h.w.game.world.scheduler.byId('20') as TradeSystem;
const of = (h: CampHall, type: string): Record<string, unknown>[] => h.events.filter((e) => e.type === type) as never;
const hall = (): CampHall & { readonly people: 'hillfolk' | 'wildwood' } => {
  const h = campHall({ kinds: ['settlement'] });
  return { ...h, people: h.reader().seenPlace(h.camp('settlement'))!.people as 'hillfolk' };
};
const thoughts = (h: CampHall, id: EntityId): string[] => (h.w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => h.w.game.registry.table<{ id: string }>('thoughts').byIndex(t.thought)?.id ?? '');

describe('the place', () => {
  it('has a fence with two ways in, a store, pens and folk behind a door that is no door; a grove has its houses above', () => {
    for (const people of ['hillfolk', 'wildwood'] as const) for (const seed of ['a', 'b', 'c']) {
      const g = steadingGround({ seed, people }, registry);
      expect(g.gaps).toHaveLength(2);
      const level = (some: readonly number[] | undefined): number[] => [...new Set((some ?? []).map((i) => g.map.zOf(i)))];
      expect(level(g.spots['pens'])).toEqual([1]);
      expect(level(g.spots['store'])).toEqual([people === 'wildwood' ? 2 : 1]);
      expect(level(g.spots['folk'])).toEqual([people === 'wildwood' ? 2 : 1]);
      expect(g.posts.length).toBeGreaterThan(20);
    }
  });

  it('is held by guards in their caravans\' kit, and a party that wins brings goods down and animals away', () => {
    const sending = sortieParty({ size: 14, skill: 'trained', armour: 'steel', hands: ['handler'], mules: 1 });
    for (const people of ['hillfolk', 'wildwood'] as const) {
      const input = sortieOnSteading(sending, { people, grain: 100 }, 1);
      const worth = (input.goods ?? []).reduce((sum, g) => sum + g.count * goodWorth(g, registry), 0);
      expect(worth).toBeGreaterThan(1500);
      expect(worth).toBeLessThan(6500);
      const pocket = new Pocket(input);
      const { entities } = pocket.game.world;
      const arms = pocket.foes.map((id) => pocket.game.registry.table<{ id: string }>('items').byIndex(entities.get(entities.get(id, C.Equipment)!.weapon, C.Item)!.type)?.id);
      expect(new Set(arms)).toEqual(new Set([people === 'wildwood' ? 'bow' : 'spear']));
      const result = pocket.seal();
      expect(result.outcome).toBe('won');
      expect(result.takings.some((t) => t.what === 'item')).toBe(true);
      expect(result.takings.some((t) => t.what === 'animal')).toBe(true);
    }
  }, LONG);
});

describe('the price', () => {
  it('is asked before it is paid, and scouts are asked nothing', () => {
    const h = hall();
    const place = h.camp('settlement');
    const rep = trade(h).reputation(h.people);
    expect(answerLines(h.words(), h.order({ place })).join(' ')).toContain('for two years');
    expect(h.send({ place })).toBe('unconfirmed');
    expect(h.reader().check(h.order({ place })).confirmations).toEqual([{ id: `robs:${h.people}`, given: false, kind: 'robs', civ: h.people, standing: { now: rep, after: rep + SETTLEMENT_REP } }]);
    expect(h.reader().check(h.order({ place, way: 'scout', squads: [], members: [h.home[0]!] })).confirmations).toEqual([]);
  }, LONG);

  it('is their regard and two visits of their caravan, holds through a save, and is over then; the hall minds', () => {
    const h = hall();
    const confirmed = [`robs:${h.people}`];
    const rep = trade(h).reputation(h.people);
    const other = h.people === 'hillfolk' ? 'wildwood' : 'hillfolk';
    const greedy = h.home[2]!;
    const { entities } = h.w.game.world;
    const trait = h.w.game.registry.table('personality').index('greedy');
    for (const id of h.home) entities.add(id, C.Personality, { ...entities.get(id, C.Personality)!, traits: id === greedy ? [trait] : [] });
    h.ends({ outcome: 'won', takings: CHEESE });
    h.raid('settlement', { confirmed });
    expect(of(h, 'PlaceSacked')).toMatchObject([{ kind: 'settlement', civ: h.people, standing: 0 }]);
    expect(trade(h).reputation(h.people)).toBe(rep + SETTLEMENT_REP);
    expect(trade(h).reputation(other)).toBeGreaterThanOrEqual(0);
    expect(h.lines.some((l) => l.includes('our raid robbed them'))).toBe(true);
    expect(thoughts(h, h.home[3]!)).toContain('robbed_neighbours');
    expect(thoughts(h, greedy)).toContain('robbed_them_well');
    expect(thoughts(h, greedy)).not.toContain('robbed_neighbours');

    h.reload();
    const { nextArrivalTick, banUntilYear } = system(h).serialize().schedule[h.people]!;
    const next = yearOf(nextArrivalTick);
    expect(trade(h).awayUntil(h.people)).toBe(banUntilYear + 1);
    // Two visits do not come: the next one, and the one after it.
    const came = [0, 1, 2].map((n) => !skipCaravan(rep + SETTLEMENT_REP, next + n, banUntilYear, 0, new RngStream(1)));
    expect(came).toEqual([false, false, true]);
    // The day of the first of them comes: nobody does, and the next is a year on.
    const state = system(h).serialize();
    system(h).deserialize({ ...state, schedule: { ...state.schedule, [h.people]: { nextArrivalTick: h.w.tick, banUntilYear } } }, undefined as never);
    h.pass(1);
    expect(system(h).serialize().activeCaravan?.civ).not.toBe(h.people);
    expect(yearOf(system(h).serialize().schedule[h.people]!.nextArrivalTick)).toBe(yearOf(h.w.tick) + 1);
  }, LONG);

  it('an unseen sneak that takes nothing costs nothing; a steading once taken stands empty of folk and goods until they are back, wary', () => {
    const h = hall();
    const confirmed = [`robs:${h.people}`];
    const rep = trade(h).reputation(h.people);
    h.ends({ outcome: 'slipped_out', seen: false, standing: 8 });
    h.raid('settlement', { way: 'sneak', confirmed });
    expect(trade(h).reputation(h.people)).toBe(rep);
    expect(of(h, 'PlaceSacked')).toEqual([]);
    h.ends({ outcome: 'won', takings: CHEESE });
    h.raid('settlement', { confirmed });
    const after = trade(h).reputation(h.people);
    expect(after).toBe(rep + SETTLEMENT_REP);
    // T-1711: its folk have carried off the rest, and nobody is robbed by a second visit, nor asked about.
    const key = h.camp('settlement');
    expect(h.reader().seenPlace(key)).toMatchObject({ goods: [], empty: {} });
    expect(placeEmpty(h.words().strings, h.reader().seenPlace(key)!)).toMatch(/^Nobody is there now\. Its folk may come back from/);
    expect(placeBare(h.words().strings, h.reader().seenPlace(key)!)).toBe('Its folk have carried off all that was left.');
    expect(answerLines(h.words(), { place: key, way: 'storm', first: [] }).join(' ')).not.toContain('guards');
    h.ends(null);
    h.raid('settlement');
    expect(h.reader().sent().at(-1)?.told).toMatchObject({ outcome: 'empty' });
    expect(h.reader().sent().at(-1)?.told?.takings ?? []).toEqual([]);
    expect(trade(h).reputation(h.people)).toBe(after);
    (h.system().reader().place(key) as { emptyUntil?: number }).emptyUntil = h.w.tick;
    h.pass(1);
    expect(h.reader().seenPlace(key)).toMatchObject({ wary: true });
    expect(h.reader().seenPlace(key)!.goods!.length).toBeGreaterThan(3);
    expect(answerLines(h.words(), { place: key, way: 'storm', first: [] }).join(' ')).toContain('who traded with us until we robbed them');
  }, LONG);

  it('a caravan of theirs at the depot has heard of it, and packs up with nothing lost or broken', () => {
    const h = hall();
    const state = system(h).serialize();
    system(h).deserialize({ ...state, schedule: { ...state.schedule, [h.people]: { nextArrivalTick: h.w.tick, banUntilYear: 0 } } }, undefined as never);
    for (let d = 0; d < 12 && system(h).serialize().activeCaravan?.state !== 'atDepot'; d += 1) h.pass(1);
    const caravan = system(h).serialize().activeCaravan!;
    expect(caravan).toMatchObject({ civ: h.people, state: 'atDepot' });
    h.w.game.world.emit({ type: 'PlaceSacked', place: h.camp('settlement'), kind: 'settlement', civ: h.people, outcome: 'won', seen: true, standing: 0, slain: [], loot: 100 } as never);
    h.w.step(2);
    expect(system(h).serialize().activeCaravan?.state).toBe('leave');
    expect(of(h, 'CaravanLeaving').at(-1)).toMatchObject({ reason: 'robbed' });
    expect(h.lines.some((l) => l.includes('Nobody shouts'))).toBe(true);
    h.reload();
    h.pass(4);
    expect(trade(h).activeCaravan()).toBeNull();
    expect(of(h, 'CaravanDeparted')).toHaveLength(1);
    expect(caravan.goods.some((id) => h.w.game.world.entities.alive(id))).toBe(false);
    expect(caravan.merchants.some((id) => h.w.game.world.entities.alive(id))).toBe(false);
  }, LONG);
});

describe('one they took', () => {
  it('is fed, sent home after four weeks without a price, and they keep his axe', () => {
    const h = hall();
    const who = h.fighters[0]!;
    const friend = h.home[0]!;
    const { entities } = h.w.game.world;
    entities.add(friend, C.Relationships, { ...entities.get(friend, C.Relationships)!, friends: [who], talkCount: [[who, 60]] });
    const arm = h.w.game.registry.table<{ id: string; name: string }>('items').byIndex(entities.get(entities.get(who, C.Equipment)!.weapon, C.Item)!.type)!.name;
    h.ends({ taken: [who], standing: 6 });
    h.raid('settlement', { confirmed: [`robs:${h.people}`] });
    expect(h.reader().held()).toMatchObject([{ id: who }]);
    expect(thoughts(h, friend)).toContain('friend_with_the_neighbours');
    expect(thoughts(h, friend)).not.toContain('friend_in_a_cage');
    expect(h.lines.some((l) => l.includes('is to be sent home by'))).toBe(true);
    const written = h.reader().grudges().find((l) => l.kind === 'kin_held')!;
    expect(grudgeText(h.words(), written, h.w.tick)).toMatch(/kind about it|gets soup/);
    h.reload();
    h.pass(SETTLEMENT_HOLD_DAYS - 3);
    expect(h.reader().held()).toHaveLength(1);
    expect(h.reader().held()[0]!.ransom).toBeUndefined();
    h.pass(5);
    expect(h.reader().held()).toEqual([]);
    expect(of(h, 'CaptiveReturned')).toMatchObject([{ dwarfId: who, how: 'sent', skill: 'animal_care' }]);
    expect(h.lines.some((l) => /The (Hillfolk|Wildwood) have sent .* home\. They kept (his|her) /.test(l) && l.includes(arm))).toBe(true);
    expect(h.w.game.world.entities.get(who, C.Body)!.parts.every((p) => p.wounds.length === 0)).toBe(true);
    expect(thoughts(h, who)).toContain('home_from_the_neighbours');
    expect(h.reader().grudges().find((l) => l.kind === 'kin_held')?.closed?.how).toBe('home');
  }, LONG);
});

describe('the place as a tale shows it', () => {
  it('is dressed, those who do not fight are behind their walls, and nothing stands in anybody\'s way', () => {
    const party = sortieParty({ size: 8, skill: 'trained', armour: 'iron', hands: ['handler'] });
    for (const people of ['hillfolk', 'wildwood'] as const) {
      const input = sortieOnSteading(party, { people, grain: 300 }, 1);
      const place = talePlace(input, registry, { biome: 'temperate_forest', season: 1 });
      const dress = [...place.things].flatMap(([i, things]) => things.map((t) => ({ i, key: t.key })));
      const folk = dress.filter((t) => t.key === (people === 'wildwood' ? 'creature:elf' : 'creature:human'));
      expect(folk.length).toBeGreaterThan(5);
      const inside = new Set(steadingGround({ seed: input.ground.seed, people }, registry).spots['folk']!.map(toPlace));
      expect(folk.every((t) => inside.has(t.i))).toBe(true);
      expect(dress.some((t) => t.key === 'building:well')).toBe(true);
      expect(place.fires.length).toBeGreaterThan(4);
      const pocket = new Pocket(input);
      const { map, world } = pocket.game;
      for (let i = 0; i < map.kind.length; i += 1) expect(place.map.kindAt(toPlace(i)) === TileKind.Wall, `${i}`).toBe(map.kindAt(i) === TileKind.Wall);
      while (!pocket.done) {
        pocket.runTo(pocket.ticks + 10);
        for (const id of [...input.party.squads.flatMap((s) => s.members), ...input.party.hands, ...pocket.foes]) {
          const p = world.entities.get(id, C.Position);
          if (p === undefined) continue;
          const kind = place.map.kindAt(toPlace(map.index(p.x, p.y, p.z)));
          expect(kind === TileKind.Tree || kind === TileKind.Boulder, `${people}, tick ${pocket.ticks}: ${p.x},${p.y}`).toBe(false);
        }
      }
      const tale = writeTale(input, pocket.seal(), { place: 'Cheddle', days: 3, way: 'n', left: 0, went: 9, beasts: [], lost: false, nth: 0, seed: 't' }, registry).map((l) => l.text);
      expect(tale.every((l) => !/[{}]/.test(l)), tale.join(' ')).toBe(true);
      expect(tale.join(' ')).toContain('guard');
      expect(tale.join(' ')).not.toMatch(/\b(human|elf|elves)/);
    }
  }, LONG);
});
