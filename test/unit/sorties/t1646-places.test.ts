/** T-1646: the places of a region, how strong they are, what they hold, and how the hall hears of them (27). */

import { describe, expect, it } from 'vitest';
import { HeadlessGame } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { WORLD_SIZE_STANDARD, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { TickContext } from '@core/system';
import { contentRegistry } from '@content/loader';
import { generate, travelCosts, wayTo, type WorldMap } from '@systems/worldgen';
import {
  caveBeast, drawHolds, drawnPlaces, placeHolders, placeKind, placeKinds, placeStrength, placesInReach,
  SCOUT_FRESH_DAYS, SORTIE_REACH, SortiesSystem, type SortiesReader,
} from '@systems/sorties';
import { Strings } from '@ui/strings';
import { placeHeldBy, placeTitle } from '@ui/place-lines';
// @ts-expect-error -- a plain .mjs script without type declarations
import { ownerlessRaids } from '../../../scripts/strings-check.mjs';
import { NEWS_YEAR } from '@systems/sorties/constants';

const registry = contentRegistry();
const SEEDS = ['t1646-a', 't1646-b', 't1646-c'];
const world = (seed: string): WorldMap => generate(seed, WORLD_SIZE_STANDARD, registry);

/** Land regions a hall may stand in, every `step`-th. */
function halls(map: WorldMap, step: number): number[] {
  const homes = Object.values(map.civHomes);
  return map.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && !homes.includes(r.id)).filter((_, i) => i % step === 0).map((r) => r.id);
}

/** A fortress in a region of a world, and a caravan of a people at its depot. */
function hall(map: WorldMap, regionId: number): { game: HeadlessGame; talk(civ: string): void; reader(): SortiesReader; system: SortiesSystem; ctx: TickContext } {
  const region = map.regions[regionId];
  const system = new SortiesSystem({ spec: { regionId }, world: map });
  const game = new HeadlessGame({ seed: map.seed, world: 'empty', worldMap: map, systems: [system] });
  expect(region).toBeDefined();
  const ctx = { world: game.world, tick: game.tick, emit: (e: never) => game.world.events.emit(e) } as unknown as TickContext;
  return { game, system, ctx, reader: () => system.reader(), talk: (civ) => system.handle({ type: 'CaravanAtDepot', civ, partyId: 1, depotId: 1 }, { ...ctx, tick: (NEWS_YEAR - 1) * TICKS_PER_YEAR }) };
}

describe('T-1646 places of a region', () => {
  it('gives every hall a beast cave in reach, but one with no land about it', () => {
    for (const seed of SEEDS) {
      const map = world(seed);
      for (const id of halls(map, 40)) {
        const places = placesInReach(map, id, registry);
        const near = travelCosts(map, id, SORTIE_REACH);
        if (near.size === 1) continue;
        expect(places.some((p) => p.kind === 'beast_cave'), `${seed} region ${id}`).toBe(true);
        expect(places.every((p) => p.region !== id && p.travel === near.get(p.region))).toBe(true);
        expect(new Set(places.map((p) => p.name)).size).toBe(places.length);
      }
    }
  });

  it('gives two halls of one world the same places, but for the first cave and the lairs of each, whichever asks first', () => {
    // A lair is of a beast that may come to that hall (18 § Great beasts), and may share its region with another place.
    const shows = (map: ReturnType<typeof world>, id: number): ReturnType<typeof placesInReach> => placesInReach(map, id, registry).filter((p) => p.kind !== 'beast_lair');
    const a = world('t1646-two');
    const b = world('t1646-two');
    const [one, two] = halls(a, 7).flatMap((id) => {
      const shared = shows(a, id);
      const other = Array.from(travelCosts(a, id, 4).keys()).find((n) => n !== id && shows(a, n).some((p) => p.first !== true && shared.some((q) => q.first !== true && q.region === p.region)));
      return other === undefined ? [] : [[id, other] as const];
    })[0] ?? [0, 0];
    const drawn = new Set(drawnPlaces(b, registry).map((p) => p.region));
    const second = new Map(shows(b, two).filter((p) => p.first !== true).map((p) => [p.region, p]));
    shows(b, one);
    const both = shows(a, one).filter((p) => p.first !== true && second.has(p.region) && drawn.has(p.region));
    expect(both.length).toBeGreaterThan(0);
    for (const p of both) expect({ ...second.get(p.region), travel: 0 }).toEqual({ ...p, travel: 0 });
    expect(drawnPlaces(a, registry)).toEqual(drawnPlaces(b, registry));
  });

  it('draws a later wave without moving a place of this one', () => {
    const map = world(SEEDS[0] as string);
    for (const id of halls(map, 200)) {
      const now = placesInReach(map, id, registry, 1);
      const later = placesInReach(map, id, registry, 5);
      expect(later).toEqual(expect.arrayContaining([...now]));
      expect(now.every((p) => p.kind === 'beast_cave')).toBe(true);
    }
  });

  it('has a strength by its grain and the years, up to its most', () => {
    const camp = placeKind(registry, 'goblin_camp').strength;
    // places.md: base 6, spread 6, one a year, 16 at most.
    expect(placeStrength(camp, 612, 4)).toBe(13);
    expect(placeStrength(camp, 0, 0)).toBe(6);
    expect(placeStrength(camp, 999, 90)).toBe(16);
    // Thirteen with a hexer besides, in a region of peril 3.
    const region = { peril: 3, civDistance: { mountainhome: 9, gloam: 9, hillfolk: 9, wildwood: 9 } };
    expect(placeHolders({ kind: 'goblin_camp', grain: 612 }, 13, region, registry)).toEqual([
      { species: 'gloam_captain', n: 1 }, { species: 'gloam_archer', n: 4 }, { species: 'gloam_warrior', n: 8 }, { species: 'gloam_hexer', n: 1 },
    ]);
    // A bear is worth near three of a cave's strength; crawlers of a large grain have a spider besides.
    expect(placeHolders({ kind: 'beast_cave', grain: 0, beast: 'bear' }, 5, region, registry)).toEqual([{ species: 'bear', n: 2 }]);
    expect(placeHolders({ kind: 'beast_cave', grain: 700, beast: 'cave_crawler' }, 5, region, registry)).toEqual([{ species: 'cave_crawler', n: 5 }, { species: 'giant_cave_spider', n: 1 }]);
  });

  it('gives every kind holders and goods that exist, and its ground a spot for each', () => {
    const map = world(SEEDS[1] as string);
    const region = halls(map, 1)[0] as number;
    for (const { id, strength } of placeKinds(registry)) {
      const holders = id === 'beast_lair' ? [{ species: 'hill_giant', n: 1 }] : placeHolders({ kind: id, grain: 500 }, strength.max, map.regions[region], registry);
      expect(holders.length, id).toBeGreaterThan(0);
      for (const h of holders) expect(registry.table('creatures').has(h.species), h.species).toBe(true);
      const goods = drawHolds(map, { kind: id, region, grain: 500 }, registry);
      expect(goods.length, id).toBeGreaterThan(0);
      expect(goods.every((g) => g.count > 0)).toBe(true);
      expect(goods.filter((g) => g.material === 'deepsilver').reduce((n, g) => n + g.count, 0)).toBeLessThanOrEqual(2);
    }
  });

  it('finds the way between regions as the map lies', () => {
    const at = (x: number, y: number): number => y * 64 + x;
    expect(wayTo(64, at(10, 10), at(10, 4))).toBe('n');
    expect(wayTo(64, at(10, 10), at(15, 14))).toBe('se');
    expect(wayTo(64, at(10, 10), at(3, 12))).toBe('w');
  });
});

describe('T-1646 what the hall knows', () => {
  const map = world('t1646-talk');
  const home = halls(map, 1).find((id) => placesInReach(map, id, registry).length >= 2) as number;

  it('hears enough of its first place to go there, and a rumour with it, then more of them, and shows only what it has been told', () => {
    const { game, system, talk, reader } = hall(map, home);
    // With the caves and the camps: which of many places is told of first is not the matter here.
    system.wave = 2;
    const near = placesInReach(map, home, registry, 2);
    talk('hillfolk');
    expect(reader().seen()).toMatchObject([{ known: 'known', days: near[0]?.travel, civ: 'hillfolk' }, { known: 'rumoured' }]);
    const rumour = reader().seen().find((p) => p.known === 'rumoured');
    expect(near.map((p) => p.kind)).toContain('bandit_camp');
    expect(rumour).toMatchObject({ kind: near[1]?.kind, days: near[1]?.travel, civ: 'hillfolk' });
    expect(rumour?.name ?? rumour?.holder ?? rumour?.goods).toBeUndefined();
    // Each talk tells of the next place, and when all are heard of, more of the nearest.
    for (const _ of near) talk('wildwood');
    expect(reader().seen()).toHaveLength(near.length);
    const known = reader().seen()[0];
    expect(known).toMatchObject({ known: 'known', name: near[0]?.name });
    expect(known?.holder?.species).toBe(caveBeast(map, near[0] as { region: number }, registry));
    expect(known?.goods?.length).toBeLessThanOrEqual(3);
    expect(known?.holders).toBeUndefined();
    const strings = new Strings(registry);
    expect(placeTitle(strings, registry, known as never)).toBe(`${near[0]?.name}, a beast cave`);
    expect(placeHeldBy(strings, registry, known as never)).not.toBe('');
    // Saved, and the same when loaded.
    const loaded = hall(map, home);
    loaded.system.wave = 2;
    loaded.system.deserialize(structuredClone(game.world.scheduler.byId('27')?.serialize()) as never, { world: loaded.game.world, registry, register: { announcement: () => undefined, panel: () => undefined } } as never);
    expect(loaded.reader().seen()).toEqual(reader().seen());
  });

  it('hears nothing from a people that thinks ill of it, or in a game with no world', () => {
    const { game, talk, reader } = hall(map, home);
    game.world.fortress.reputation.hillfolk = -1;
    talk('hillfolk');
    expect(reader().seen()).toEqual([]);
    expect(new SortiesSystem({ spec: { regionId: home } }).inReach()).toEqual([]);
  });

  it('counts the holders in a fresh report of the scouts, and no more once it is old', () => {
    const { game, system, ctx, reader } = hall(map, home);
    const place = system.inReach()[0] as never;
    system.learn(place, 'scouted', 'scouts', ctx);
    const seen = reader().seen()[0];
    expect(seen?.holders).toEqual(reader().holders(seen?.key ?? ''));
    expect(seen?.goods).toHaveLength(reader().places()[0]?.goods.length ?? -1);
    game.world.calendar.setTick(game.tick + SCOUT_FRESH_DAYS * TICKS_PER_DAY);
    expect(reader().seen()[0]).toMatchObject({ known: 'scouted', scoutedDays: SCOUT_FRESH_DAYS });
    expect(reader().seen()[0]?.holders).toBeUndefined();
  });

  it('keeps the world of a game, and what it has heard, through a save', () => {
    const game = new HeadlessGame({ seed: map.seed, world: 'flat-test', worldMap: map });
    const system = game.world.scheduler.byId('27') as SortiesSystem;
    const ctx = { world: game.world, tick: game.tick, emit: (e: never) => game.world.events.emit(e) } as unknown as TickContext;
    system.learn({ kind: 'beast_cave', region: home, grain: 5, name: 'Test Hole', travel: 3 }, 'known', 'traders', ctx, 'hillfolk');
    const back = roundTrip(game).game;
    expect(back.worldMap?.seed).toBe(map.seed);
    expect(back.hash()).toBe(game.hash());
    expect(back.world.readers.of<SortiesReader>('27').places()).toEqual(system.reader().places());
  });
});

describe('T-1646 the word', () => {
  it('finds a text that says raid and not whose', () => {
    const texts: [string, string][] = [
      ['a', "'The raid is gone.'"], ['b', "'Raids from Spring.'"], ['c', "'A goblin raid, a {civ} raid, a bandit raid and our raid.'"], ['d', "'{raids} and 4 raiders'"],
    ];
    expect(ownerlessRaids(texts).map(([key]: [string, string]) => key)).toEqual(['a', 'b']);
  });
});
