/**
 * Faults of the hall's own raids found on 2026-12-29 (`02-systems/27-sorties.md` § The fight, *The cave*, *Loot*), each as it was seen.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import { Pocket } from '@app/pocket';
import { PathingCore } from '@core/pathfinding';
import type { EntityId } from '@core/types';
import type { TickContext } from '@core/system';
import { killCreature } from '@systems/health/tick';
import { caveGround } from '@systems/sorties/ground-cave';
import { placeKind } from '@systems/sorties/tables';
import { captainThing } from '@systems/sorties/old-things';
import { drawnPlaces, placesInReach } from '@systems/sorties/places';
import { generate } from '@systems/worldgen';
import type { HeldGood } from '@systems/sorties/holds';
import type { HeardPlace } from '@systems/sorties/state';
import { sortieOn, sortieParty } from '../../scenarios/sortie-caves';
import { campHall } from './camp-hall';

const registry = contentRegistry();

/** The insides of a fight that a test has to see: whether they are found out, and who leads which beast. */
interface Inside { readonly conduct: { readonly seen: boolean; readonly led: ReadonlyMap<EntityId, EntityId> }; readonly game: { readonly world: { tickContext(system: unknown): TickContext; readonly scheduler: { byId(id: string): unknown } } } }

describe('what a sneak had in hand as it was found out', () => {
  it('newts in their cages are set down with the rest and taken again when the cave is theirs', () => {
    const party = sortieParty({ size: 7, skill: 'trained', armour: 'iron', hands: ['miner'] });
    const input = sortieOn(party, { beast: 'cave_crawler', strength: 6, volcano: true, goods: [{ what: 'animal', good: 'ember_newt', count: 3, on: 'pool' }] }, 27, { way: 'sneak', cages: 3, first: ['ember_newt'] });
    const r = new Pocket(input).seal();
    expect([r.outcome, r.seen]).toEqual(['won', true]);
    expect(r.takings).toEqual([{ what: 'animal', good: 'ember_newt', count: 3 }]);
    expect(r.remains[0]?.count).toBe(0);
  });

  it("a goat of the hall's on its rope is taken by another when the one who led it has died", () => {
    const party = sortieParty({ size: 6, skill: 'good', armour: 'iron' });
    const input = { ...sortieOn(party, { beast: 'cave_crawler', strength: 6 }, 14, { way: 'sneak' }), ours: [{ key: 'line/0', what: 'animal' as const, good: 'goat', count: 1, name: 'Bim' }] };
    const fight = new Pocket(input);
    const inside = fight as unknown as Inside;
    while (!inside.conduct.seen && !fight.runTo(fight.ticks + 1));
    const leader = [...inside.conduct.led.values()][0] as EntityId;
    killCreature(inside.game.world.tickContext(inside.game.world.scheduler.byId('17')), leader, 'killed', 0);
    const r = fight.seal();
    expect([r.outcome, r.dead.map((d) => d.id)]).toEqual(['won', [leader]]);
    expect(r.ours).toEqual([{ key: 'line/0', count: 1 }]);
  });
});

describe('a cave under a volcano', () => {
  // The first two are caves whose way down lay in a corner that its own hole cut off.
  it.each([105, 113, 1, 2, 3])('lets them down to its pool and to all of its rock (%i)', (n) => {
    const ground = caveGround({ seed: `g${n}`, rock: 'limestone', volcano: true }, registry);
    const { connectivity } = new PathingCore(ground.map);
    for (const [spot, tiles] of Object.entries(ground.spots)) for (const t of tiles) expect(connectivity.reachable(ground.edge, t, 'walker'), spot).toBe(true);
  });
});

describe('a hold whose people are back', () => {
  it('has their arms once, what was left there, and one thing with a name in the captain\'s hand', () => {
    const h = campHall({ kinds: ['goblin_hold'], minDays: 1, squad: 'iron5-skilled' });
    const key = h.camp('goblin_hold');
    const place = h.reader().place(key) as HeardPlace;
    const [named] = captainThing({ seed: 'x' } as never, place, 'captain', registry, 3, 0) as HeldGood[];
    const left: HeldGood = { what: 'item', good: 'bar', material: 'steel', count: 2, on: 'cellar' };
    expect(placeKind(registry, 'goblin_hold').strength.emptyYears).toBeGreaterThan(0);
    // Each time the hall has taken it anew: some of the draws have a named thing of their own.
    for (let taken = 1; taken <= 12; taken += 1) {
      place.goods = [{ what: 'arms', count: 1, on: 'holder' }, { what: 'wand', count: 1, on: 'holder' }, left, named!];
      Object.assign(place, { taken, emptyUntil: h.w.game.tick + TICKS_PER_DAY });
      h.pass(2);
      expect(place.emptyUntil).toBeUndefined();
      expect(place.goods.filter((g) => g.what === 'arms')).toHaveLength(1);
      expect(place.goods.filter((g) => g.what === 'wand').length).toBeLessThanOrEqual(1);
      expect(place.goods.filter((g) => g.what === 'artifact')).toEqual([named]);
      expect(place.goods).toContainEqual(left);
    }
  }, 240_000);
});

describe("a hall of the player's own that fell", () => {
  it('is all there is in its region, in place of the camp or the barrows that were there', () => {
    const world = generate('own-halls', WORLD_SIZE_STANDARD, registry);
    const reach = (hall: number, ruins: readonly number[]): ReturnType<typeof placesInReach> =>
      placesInReach({ ...world, regions: [...world.regions], ruins: ruins.map((regionId) => ({ regionId, fortress: 'Oldhome', endedTick: 5 * TICKS_PER_DAY }) as never) }, hall, registry);
    let seen = 0;
    for (const place of drawnPlaces(world, registry).filter((p) => p.kind === 'bandit_camp').slice(0, 5)) {
      const hall = world.regions.find((r) => r.biome !== 'ocean' && r.id !== place.region && reach(r.id, []).some((p) => p.region === place.region))?.id;
      if (hall === undefined) continue;
      expect(reach(hall, []).filter((p) => p.region === place.region).map((p) => p.kind)).toEqual(['bandit_camp']);
      expect(reach(hall, [place.region]).filter((p) => p.region === place.region).map((p) => [p.kind, p.name])).toEqual([['old_hall', 'Oldhome']]);
      seen += 1;
    }
    expect(seen).toBeGreaterThan(2);
  });
});
