/** T-1657: old halls, barrow fields and the lairs of great beasts (27 § Places of a region, § The fight; 18 § What a grave wants back, § Great beasts, A lair robbed). */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { talePlace, toPlace } from '@app/tale-place';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import type { PocketTaking } from '@core/pocket';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { drawHolds, placesInReach, writeTale } from '@systems/sorties';
import { hallHolders, hourOfFight, moundHolders } from '@systems/sorties/fight';
import { oldStory } from '@systems/sorties/old-story';
import { beastsOf, greatBeastRows } from '@systems/threats/beast-schedule';
import { gravesHour } from '@systems/threats/grave-walk';
import type { ThreatsReader } from '@systems/threats/reader';
import { generate, type RuinRecord } from '@systems/worldgen';
import { answerLines } from '@ui/sorties/send-words';
import { sortieParty } from '../../scenarios/sortie-caves';
import { sortieOnOld } from '../../scenarios/sortie-old';
import { registry } from '../ui/ui-fixture';
import { campHall, type CampHall } from './camp-hall';

const LONG = 300_000;
const world = generate('t1657-places', WORLD_SIZE_STANDARD, registry);
const land = world.regions.filter((r) => !['ocean', 'glacier'].includes(r.biome));
const threats = (h: CampHall): ThreatsReader => h.w.readers.of<ThreatsReader>('18');
const of = (h: CampHall, type: string): Record<string, unknown>[] => h.events.filter((e) => e.type === type) as never;
const stands = (h: CampHall): number => h.w.game.world.fortress.reputation.hillfolk ?? 0;
const alive = (h: CampHall, id: EntityId): boolean => h.w.game.world.entities.alive(id);

describe('where they lie', () => {
  it('each great beast the hall may meet has one lair, where it is at home and nobody else is if that can be', () => {
    let seen = 0;
    for (const hall of land.filter((_, k) => k % 97 === 0)) {
      const all = placesInReach(world, hall.id, registry, 3);
      const lairs = all.filter((p) => p.kind === 'beast_lair');
      const kinds = beastsOf(registry, hall.biome, hall.peril).map((b) => b.species);
      expect(new Set(lairs.map((p) => p.beast)).size).toBe(lairs.length);
      for (const lair of lairs) {
        seen += 1;
        expect(kinds).toContain(lair.beast);
        expect(lair.travel).toBeGreaterThanOrEqual(2);
        expect(greatBeastRows(registry).find((r) => r.species === lair.beast)?.biomes).toContain(world.regions[lair.region]?.biome);
      }
      expect(placesInReach(world, hall.id, registry, 1).some((p) => p.kind !== 'beast_cave')).toBe(false);
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('a hall of the player\'s own lies there under its name, with its things, and one on the hall\'s own ground does not', () => {
    const [hall, there] = [land[200]!, land.find((r) => r.id !== land[200]!.id && placesInReach(world, land[200]!.id, registry, 3).some((p) => p.region === r.id))!];
    const ruin = (regionId: number): RuinRecord => ({
      fortress: 'Sootdelve', regionId, endedTick: 3 * 112 * TICKS_PER_DAY, tileCount: 0, materials: [], tiles: '',
      items: [{ tile: 0, type: 'figurine', material: 'silver', count: 3, quality: 2 }, { tile: 0, type: 'drink', material: 'ale', count: 90, quality: 1 }],
    }) as unknown as RuinRecord;
    const own = placesInReach({ ...world, regions: [...world.regions], ruins: [ruin(there.id), ruin(hall.id)] }, hall.id, registry, 3).filter((p) => p.ended !== undefined);
    expect(own).toMatchObject([{ kind: 'old_hall', region: there.id, name: 'Sootdelve' }]);
    const goods = drawHolds({ ...world, ruins: [ruin(there.id)] }, own[0]!, registry);
    expect(goods.find((g) => g.good === 'figurine')).toMatchObject({ material: 'silver', quality: 2 });
    expect(goods.some((g) => g.good === 'drink')).toBe(false);
    const story = oldStory(world.seed, { name: 'Sootdelve', region: there.id, dead: true, ended: own[0]!.ended! }, registry);
    expect(story.fell).toBeUndefined();
    expect(story.lived).toMatch(/year 4\b/);
  });
});

describe('who is up, and when', () => {
  it('the restless dead rise at dusk, the dead of the mounds with their mounds, and those laid to rest never', () => {
    const dead = [{ species: 'restless_dead', n: 3 }];
    expect(hourOfFight(dead, 'storm', registry)).toBe(6);
    expect(hallHolders(dead, 'storm', registry).every((h) => h.kind === 'beast' && h.rises === 'dusk')).toBe(true);
    expect(hourOfFight(dead, 'sneak', registry)).toBe(22);
    expect(hallHolders(dead, 'sneak', registry).every((h) => h.kind === 'beast' && h.rises === undefined && !h.asleep)).toBe(true);
    const mounds = moundHolders(4, 'storm', { dug: [0, 1], quiet: [0] });
    expect(mounds.map((h) => h.kind === 'beast' && [h.grave, h.rises])).toEqual([[1, undefined], [2, 'mound'], [3, 'mound']]);
  });

  it('an old hall is dug, its traps are done with, and the next raid finds it so; its tale has its story', () => {
    const sending = sortieParty({ size: 7, skill: 'trained', armour: 'iron', hands: ['miner'] });
    const input = sortieOnOld(sending, { kind: 'old_hall', grain: 600 }, 1);
    const result = new Pocket(input).seal();
    expect(result.outcome).toBe('won');
    expect(result.marks?.dug?.length).toBeGreaterThan(0);
    const again = new Pocket({ ...input, seed: `${input.seed}|2`, goods: result.remains, ground: { ...input.ground, marks: result.marks! } }).seal();
    expect(again.moments.filter((m) => m.kind === 'dug' && m.what === 'vault')).toHaveLength(0);
    expect(again.marks?.spent ?? []).toEqual(expect.arrayContaining([...(result.marks?.spent ?? [])]));
    const story = oldStory('t', { name: 'Emberhall', region: 3, dead: true }, registry);
    const tale = writeTale(input, result, { place: 'Emberhall', days: 4, way: 'n', left: 0, went: 8, beasts: [], lost: false, nth: 0, seed: 't', story }, registry);
    expect(tale.map((l) => l.text)).toEqual(expect.arrayContaining([story.lived, story.fell, story.page]));
    expect(tale.length).toBeLessThanOrEqual(10);
    expect(tale.every((l) => !/[{}]/.test(l.text))).toBe(true);
  }, LONG);

  it('a sneak on the restless dead finds them up, and its tale does not say that they slept', () => {
    const sending = sortieParty({ size: 5, skill: 'trained', armour: 'iron' });
    const input = [100, 300, 500, 700, 900].map((grain) => sortieOnOld(sending, { kind: 'old_hall', grain }, 1, { way: 'sneak' })).find((i) => i.holders.some((h) => h.species === 'restless_dead'))!;
    const tale = writeTale(input, new Pocket(input).seal(), { place: 'Emberhall', days: 1, way: 'n', left: 0, went: 5, beasts: [], lost: false, nth: 0, seed: 't' }, registry).map((l) => l.text);
    expect(tale.filter((l) => / slept| lay asleep|all awake| woke /.test(l))).toEqual([]);
    expect(tale.some((l) => /restless dead (held|were)/.test(l))).toBe(true);
  }, LONG);

  it('the restless dead whom the sunrise laid down are there the next time, those struck down are not, and the log says how many', () => {
    const h = campHall({ kinds: ['old_hall'] });
    const place = h.system().reader().place(h.camp('old_hall')) as { grain: number };
    place.grain = 700;
    const count = (): number => h.reader().holders(h.camp('old_hall')).reduce((n, r) => n + r.n, 0);
    const before = count();
    expect(before).toBeGreaterThan(2);
    h.ends({ outcome: 'won', standing: before - 2, slain: [{ species: 'restless_dead', n: 2 }], laid: true });
    h.raid('old_hall', { way: 'sneak' });
    expect(h.events.filter((e) => e.type === 'SortieReturned')).toMatchObject([{ outcome: 'dead_lie', lie: before - 2 }]);
    expect(h.lines.some((l) => new RegExp(`${String(before - 2)} of its dead lies? there still\\.`).test(l))).toBe(true);
    expect(count()).toBe(before - 2);
    h.pass(60);
    expect(count()).toBe(before - 2);
  }, LONG);

  it('a great beast in its lair does not run, and a sneak that wakes it does', () => {
    const sending = sortieParty({ size: 7, skill: 'trained', armour: 'iron' });
    const storms = [0, 1, 2].map((n) => new Pocket(sortieOnOld(sending, { kind: 'beast_lair', grain: 0, beast: 'iron_boar' }, n)).seal());
    expect(storms.every((r) => r.holders.fled === 0)).toBe(true);
    expect(storms.some((r) => r.takings.some((t) => t.good === 'iron_bristle'))).toBe(true);
    const sneaks = Array.from({ length: 8 }, (_, n) => new Pocket(sortieOnOld(sending, { kind: 'beast_lair', grain: 0, beast: 'hoard_drake' }, n, { way: 'sneak' })).seal());
    const heard = sneaks.filter((r) => r.seen);
    expect(heard.length).toBeGreaterThan(0);
    expect(heard.every((r) => r.moments.some((m) => m.kind === 'ran'))).toBe(true);
  }, LONG);
});

const grave = (n: number, good: string): PocketTaking => ({ what: 'grave', good, material: good === 'ring' ? 'silver' : 'bronze', count: 1, quality: 1, grave: n });
const TOOK = [grave(0, 'helm'), grave(0, 'ring'), grave(1, 'helm'), grave(1, 'ring')];
const robbed = (): CampHall => {
  const h = campHall({ kinds: ['barrow_field'] });
  h.ends({ outcome: 'won', standing: 1, waiting: 1, takings: TOOK, marks: { dug: [0, 1], quiet: [0] } });
  h.raid('barrow_field');
  return h;
};

describe('what a grave wants back', () => {
  it('the one left in its mound comes by night for its own, takes it and harms nobody; the Hillfolk mind the mounds and the amends', () => {
    const h = campHall({ kinds: ['barrow_field'] });
    // The Hillfolk mind it, and the cold of its dead.
    expect(answerLines(h.words(), h.order({ place: h.camp('barrow_field') }))).toHaveLength(2);
    const before = stands(h);
    h.ends({ outcome: 'won', standing: 1, waiting: 1, takings: TOOK, marks: { dug: [0, 1], quiet: [0] } });
    h.raid('barrow_field');
    expect(stands(h)).toBe(before - 20);
    expect(h.system().reader().place(h.camp('barrow_field'))?.marks).toEqual({ dug: [0, 1], quiet: [0] });
    const [told] = of(h, 'GraveRobbed') as unknown as [{ graves: { grave: number; things: EntityId[] }[] }];
    expect(told.graves).toMatchObject([{ grave: 1 }]);
    // Two mounds had the same in them, and the line says it once.
    expect(h.lines.some((l) => l.includes('It brings 2 bronze helms and 2 silver rings, worth '))).toBe(true);
    const things = told.graves[0]!.things;
    expect(things).toHaveLength(2);
    // One of the hall wears it by now.
    const wearer = h.home[0]!;
    h.reload();
    h.w.game.world.services.items!.attachToCarrier(things[0]!, wearer);
    expect(threats(h).graves!()).toMatchObject([{ place: h.camp('barrow_field'), walks: 0, things: 2 }]);
    // A night may be too short for both things, and then it comes again.
    for (let d = 0; d < 12 && threats(h).graves!().length > 0; d += 1) h.pass(1);
    expect(of(h, 'GraveWalkerCame').length).toBeLessThanOrEqual(3);
    expect(of(h, 'GraveWalkerGone').at(-1)).toMatchObject({ how: 'has', left: 0 });
    expect(things.some((id) => alive(h, id))).toBe(false);
    expect(alive(h, wearer)).toBe(true);
    expect(of(h, 'AttackResolved')).toHaveLength(0);
    expect(stands(h)).toBe(before - 15);
    expect(threats(h).graves!()).toEqual([]);
    const name = h.system().reader().place(h.camp('barrow_field'))!.name;
    expect(h.lines.some((l) => l.includes(`The dead one from ${name} has what was its own, `))).toBe(true);
  }, LONG);

  it('struck down it is at rest, and with its things gone from the hall it does not come', () => {
    const h = robbed();
    const things = (of(h, 'GraveRobbed')[0]!['graves'] as { things: EntityId[] }[])[0]!.things;
    for (let k = 0; k < 24 * 9 && threats(h).graves!()[0]?.walks === 0; k += 1) h.w.step(50);
    const walker = threats(h).graves!()[0]!.walks;
    expect(walker).toBeGreaterThan(0);
    h.reload();
    h.w.game.world.emit({ type: 'DamageDealt', defenderId: walker, attackerId: h.home[0]!, part: 'head', damageType: 'edge', amount: 10_000 });
    h.w.step(5);
    expect(alive(h, walker)).toBe(false);
    expect(of(h, 'GraveWalkerGone')).toMatchObject([{ how: 'slain' }]);
    expect(things.every((id) => alive(h, id))).toBe(true);
    expect(threats(h).graves!()).toEqual([]);

    const late = robbed();
    for (let k = 0; k < 24 * 9 && threats(late).graves!()[0]?.walks === 0; k += 1) late.w.step(50);
    const [own] = of(late, 'GraveRobbed')[0]!['graves'] as { things: EntityId[] }[];
    const out: Record<string, unknown>[] = [];
    const { game } = late.w;
    const ctx = { world: game.world, readers: late.w.readers, registry: game.registry, tick: game.tick, emit: (e: Record<string, unknown>) => out.push(e) } as unknown as TickContext;
    const all = [...own!.things];
    expect(gravesHour(ctx, [{ place: late.camp('barrow_field'), grave: 1, things: all, due: 0, nights: 1, walks: { id: threats(late).graves!()[0]!.walks, since: 0, goal: 0, has: all } }], false, true)).toEqual([]);
    // The sun rose as it took up the last of them.
    expect(out).toMatchObject([{ type: 'GraveWalkerGone', how: 'has', left: 0, again: false }]);

    const sold = robbed();
    for (const { things: all } of of(sold, 'GraveRobbed')[0]!['graves'] as { things: EntityId[] }[]) for (const id of all) sold.w.game.world.services.items!.destroy(id, 'sold');
    sold.pass(9);
    expect(of(sold, 'GraveWalkerCame')).toHaveLength(0);
    expect(threats(sold).graves!()).toEqual([]);
  }, LONG);
});

describe('the beast abroad and at the gate', () => {
  it('slain in its lair it rests with the rest of them; robbed and awake it comes to the hall for its own; asleep it never knows', () => {
    const h = campHall({ kinds: ['beast_lair'], peril: 2 });
    const beast = h.system().reader().place(h.camp('beast_lair'))!.beast!;
    const heap: PocketTaking[] = [{ what: 'item', good: 'ring', material: 'gold', count: 2 }];
    h.ends({ outcome: 'slipped_out', seen: false, standing: 1, takings: heap });
    h.raid('beast_lair', { way: 'sneak' });
    expect(of(h, 'BeastRobbed')).toHaveLength(0);
    h.ends({ outcome: 'slipped_out', seen: true, standing: 1, takings: heap });
    h.raid('beast_lair', { way: 'sneak' });
    expect(of(h, 'BeastRobbed')).toMatchObject([{ species: beast, place: h.camp('beast_lair') }]);
    expect(threats(h).beasts!()?.robbed).toBe(beast);
    h.reload();
    for (let d = 0; d < 20 && !h.events.some((e) => e.type === 'ThreatWarning' && (e as never as { species: string }).species === beast); d += 1) h.pass(1);
    expect(h.events.some((e) => e.type === 'ThreatWarning' && (e as never as { species: string }).species === beast)).toBe(true);
    expect(threats(h).beasts!()?.robbed).toBeNull();
    h.ends({ outcome: 'won', standing: 0, takings: heap });
    // It is on its way here: the party that goes for it now finds it at home, which is as well.
    h.raid('beast_lair');
    expect(threats(h).beasts!()?.coming).toBeNull();
    expect(threats(h).beasts!()?.visits.at(-1)).toMatchObject({ species: beast, outcome: 'slain', abroad: true });
    expect(h.system().reader().holders(h.camp('beast_lair'))).toEqual([]);
  }, LONG);

  it('one that was at the hall leaves tracks to its lair, and what it carried off is written against it and lies there', () => {
    const h = campHall({ kinds: ['beast_lair'], peril: 2 });
    const { w } = h;
    const beast = h.system().reader().place(h.camp('beast_lair'))!.beast!;
    h.system().deserialize({ stateVersion: 1 } as never, { world: w.game.world, registry: w.game.registry } as never);
    const e = w.game.world.entities;
    const party = e.create('party');
    e.add(party, C.Party, { civ: 'beast', purpose: 'beast', members: [], leaderId: 0, state: 'retreat', outcome: 'looted', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: 1, beast: { species: beast } } as never);
    const ring = w.spawnItem('figurine', 'gold', w.index(30, 30, 32), 1, 5);
    w.game.world.services.losses!.carriedOff(ring, party, { world: w.game.world, tick: w.game.tick, registry: w.game.registry, readers: w.readers, emit: (x: never) => w.game.world.events.emit(x) } as never);
    w.game.world.emit({ type: 'BeastLeft', partyId: party, species: beast, outcome: 'sated', took: [] });
    w.step(2);
    expect(h.system().reader().place(h.camp('beast_lair'))).toMatchObject({ known: 'known', from: 'tracks' });
    expect(h.reader().grudges()).toMatchObject([{ kind: 'beast_took', place: h.camp('beast_lair'), things: [{ type: 'figurine' }] }]);
    expect(h.lines.some((l) => l.includes(h.system().reader().place(h.camp('beast_lair'))!.name))).toBe(true);
  }, LONG);
});

describe('the places as a tale shows them', () => {
  it('each kind has its own dress, a light where the party goes, and nothing in anybody\'s way', () => {
    const party = sortieParty({ size: 8, skill: 'trained', armour: 'iron', hands: ['miner'] });
    const places = [
      { kind: 'old_hall', grain: 800 }, { kind: 'old_hall', grain: 100 }, { kind: 'barrow_field', grain: 500 },
      { kind: 'beast_lair', grain: 0, beast: 'hoard_drake' }, { kind: 'beast_lair', grain: 0, beast: 'dawn_troll' }, { kind: 'beast_lair', grain: 0, beast: 'old_root' },
    ] as const;
    places.forEach((of, n) => {
      const input = sortieOnOld(party, of, n);
      const place = talePlace(input, registry, { biome: 'temperate_forest', season: 0 });
      expect(place.things.size, `${n}`).toBeGreaterThan(10);
      expect(place.torches.length, `${n}`).toBeGreaterThan(2);
      const pocket = new Pocket(input);
      const { map, world } = pocket.game;
      for (let i = 0; i < map.kind.length; i += 1) expect(place.map.kindAt(toPlace(i)) === TileKind.Wall, `${n}: ${i}`).toBe(map.kindAt(i) === TileKind.Wall);
      while (!pocket.done) {
        pocket.runTo(pocket.ticks + 10);
        for (const id of [...input.party.squads.flatMap((s) => s.members), ...input.party.hands, ...pocket.foes]) {
          const p = world.entities.get(id, C.Position);
          if (p === undefined) continue;
          const kind = place.map.kindAt(toPlace(map.index(p.x, p.y, p.z)));
          expect(kind === TileKind.Tree || kind === TileKind.Boulder, `${n}, tick ${pocket.ticks}: ${p.x},${p.y}`).toBe(false);
        }
      }
    });
  }, LONG);
});
