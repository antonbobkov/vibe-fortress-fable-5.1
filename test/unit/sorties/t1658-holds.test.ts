/** T-1658, goblin holds: the ground, who stands where, what goes along for the wall, the fight before it and in it, the captain's own thing, and what comes of a hold that is taken. */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { PocketInput, PocketResult } from '@core/pocket';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import type { ItemsSystem } from '@systems/items';
import type { HeardPlace } from '@systems/sorties/state';
import { holdGround } from '@systems/sorties/ground-hold';
import { artifactAway, holdHolders, theirs, withOurs } from '@systems/sorties/hold';
import { placeStrength } from '@systems/sorties/holders';
import type { HeldGood } from '@systems/sorties/holds';
import { captainThing } from '@systems/sorties/old-things';
import { placeKind } from '@systems/sorties/tables';
import { writeTale } from '@systems/sorties/tale';
import { takingsText } from '@ui/sorties/send-words';
import { fromAbove, whereOf } from '@ui/sorties/tale-show';
import { Strings } from '@ui/strings';
import { sortieParty, type SortieSending } from '../../scenarios/sortie-caves';
import { HOLD_GOODS, sortieOnHold } from '../../scenarios/sortie-holds';
import { registry } from '../ui/ui-fixture';
import { campHall } from './camp-hall';
import type { RaidHall } from './raid-hall';

const LONG = 240_000;
const SEEDS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** Every tile one gets to from `from` without a jump: beside it, or up and down a slope. */
function reach(ground: ReturnType<typeof holdGround>, from: TileIndex, open: readonly TileIndex[] = []): Set<TileIndex> {
  const { map } = ground;
  const free = (i: TileIndex): boolean => i >= 0 && ([TileKind.Floor, TileKind.Ramp].includes(map.kindAt(i)) || open.includes(i));
  const seen = new Set([from]);
  for (const i of seen) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const side = map.offset(i, dx, dy, 0);
        if (free(side)) seen.add(side);
        if (map.kindAt(i) === TileKind.Ramp && side >= 0 && map.kindAt(side) === TileKind.Wall && free(map.offset(side, 0, 0, 1))) seen.add(map.offset(side, 0, 0, 1));
        const low = side < 0 ? -1 : map.offset(side, 0, 0, -1);
        if (low >= 0 && map.kindAt(side) === TileKind.Open && map.kindAt(low) === TileKind.Ramp) seen.add(low);
      }
    }
  }
  return seen;
}

describe('T-1658: the ground of a hold', () => {
  it.each(SEEDS)('is shut until its gate is open, and then all of it can be come to: %s', (seed) => {
    const ground = holdGround({ seed }, registry);
    const { hold } = ground;
    const without = reach(ground, ground.camp);
    for (const inside of [ground.goal, hold.gate.inside, hold.rope.top, ground.beds![0]!]) expect(without.has(inside)).toBe(false);
    for (const before of [...hold.gate.stand, hold.rope.foot, ...ground.way]) expect(without.has(before)).toBe(true);
    const within = reach(ground, ground.camp, hold.gate.tiles);
    for (const spot of [ground.goal, hold.rope.top, ...ground.beds!, ...ground.spots['cellar']!, ...ground.spots['cages']!, ...ground.walk!]) expect(within.has(spot)).toBe(true);
    // The trollkin are penned until somebody lifts the bars.
    expect(within.has(ground.pen![0]!)).toBe(false);
    expect(reach(ground, ground.goal, hold.bars).has(ground.pen![0]!)).toBe(true);
  });

  it('has its people where the hour has them, in worse arms than a raid\'s', () => {
    const people = [{ species: 'gloam_captain', n: 2 }, { species: 'gloam_archer', n: 8 }, { species: 'gloam_warrior', n: 16 }, { species: 'trollkin', n: 3 }] as never;
    const at = (way: 'storm' | 'sneak', wary = false): Record<string, number> => {
      const count: Record<string, number> = {};
      for (const h of holdHolders(people, way, { peril: 3, wary })) if (h.kind === 'raider') count[h.at ?? ''] = (count[h.at ?? ''] ?? 0) + 1;
      return count;
    };
    expect(at('storm')).toEqual({ fire: 16, walk: 8, gap: 2, pen: 3 });
    expect(at('sneak')).toEqual({ bed: 20, walk: 2, gap: 2, fire: 2, pen: 3 });
    expect(at('sneak', true)).toEqual(at('storm'));
    const tiers = new Map(holdHolders(people, 'storm', { peril: 3 }).map((h) => [h.species, h.kind === 'raider' ? h.gearTier : 0]));
    expect([tiers.get('gloam_captain'), tiers.get('gloam_warrior')]).toEqual([4, 2]);
  });

  it('comes back a quarter stronger each time it is taken, and never past the most', () => {
    const row = placeKind(registry, 'goblin_hold').strength;
    expect([0, 1, 2, 9].map((n) => placeStrength(row, 500, 0, n))).toEqual([25, 31, 37, 50]);
    expect(placeStrength(placeKind(registry, 'goblin_camp').strength, 500, 0, 3)).toBe(placeStrength(placeKind(registry, 'goblin_camp').strength, 500, 0));
  });
});

let steel: SortieSending | undefined;
const party = (): SortieSending => (steel ??= sortieParty({ size: 12, shots: 3, skill: 'trained', armour: 'steel', hands: ['medic', 'miner'], mules: 2 }));
const fight = (more: Partial<PocketInput>, hold: Partial<Parameters<typeof sortieOnHold>[1]> = {}, n = 1): { input: PocketInput; result: PocketResult } => {
  const input = sortieOnHold(party(), { strength: 22, ...hold }, n, more);
  return { input, result: new Pocket(input).seal() };
};
const tale = (input: PocketInput, result: PocketResult): readonly { beat: string; text: string }[] =>
  writeTale(input, result, { place: 'Crow\'s Knuckle', days: 6, way: 'ne', left: 0, went: 14, beasts: [], lost: false, nth: 1, seed: 't1658' } as never, registry);

describe('T-1658: the fight for a hold', () => {
  it('goes up with a keg, the walk is cleared, and the captain has what he had', () => {
    const thing = captainThing({ seed: 't1658' } as never, { kind: 'goblin_hold', region: 1 }, 'captain', registry, 3, 0)[0]!;
    const { input, result } = fight({}, { goods: [...HOLD_GOODS, thing] });
    const gate = result.moments.find((m) => m.kind === 'gate')!;
    expect(gate).toMatchObject({ what: 'powder_keg' });
    expect(gate.at).toBeLessThan(400);
    expect(result.moments.some((m) => m.kind === 'pen')).toBe(true);
    expect(result.outcome).toBe('won');
    expect(result.takings.some((t) => t.art?.design.name === thing.art!.design.name)).toBe(true);
    const told = tale(input, result);
    expect(told.map((l) => l.beat)).toEqual(expect.arrayContaining(['in.wall.day', 'gate.powder_keg', 'captain.had']));
    expect(told.length).toBeLessThanOrEqual(12);
    // The picture is on the gate as it goes, and from over the walk.
    expect(whereOf(result, gate.at)).toBe(gate.where);
    expect(whereOf(result, gate.at + 200)).toBeNull();
    // The same again.
    expect(new Pocket(input).seal().digest).toBe(result.digest);
  }, LONG);

  it('is hewn open where there is no keg', () => {
    const { result } = fight({ means: 'axes', turnBack: 0 });
    expect(result.moments.find((m) => m.kind === 'gate')).toMatchObject({ what: 'axes', n: 0 });
  }, LONG);

  it('is gone over by night with two ropes', () => {
    const { result } = fight({ way: 'sneak' });
    const over = result.moments.find((m) => m.kind === 'over')!;
    expect(over.at).toBeGreaterThan(60);
    expect(result.moments.some((m) => m.kind === 'gate')).toBe(false);
  }, LONG);

  it('has more in it than the send screen can name', () => {
    const goods = ['bar', 'rope', 'bag', 'cloth', 'log', 'mace', 'spear', 'pick', 'ring', 'amulet', 'figurine'];
    const takings = goods.map((good) => ({ what: 'item', good, material: 'iron', count: 2 }));
    const said = (n: number): string => takingsText({ registry, strings: new Strings(registry) } as never, { takings: takings.slice(0, n), ours: [], about: false } as never, '');
    expect(said(10)).not.toContain('other things');
    expect(said(11)).toMatch(/ and other things$/);
    expect(said(11).split(', ')).toHaveLength(9);
  });

  it('looks down from the walk while anybody is up there', () => {
    const input = sortieOnHold(party(), { strength: 22 }, 1);
    const pocket = new Pocket(input);
    const { readers, map } = pocket.game.world;
    const ground = holdGround(input.ground as never, registry);
    const at = map.unpack(ground.camp);
    expect(fromAbove({ readers } as never, at)).toEqual({ ...at, z: at.z + 1 });
    for (const id of readers.entities.with(C.Creature)) if (readers.entities.get(id, C.Position)?.z === at.z + 1) pocket.game.world.entities.destroy(id);
    expect(fromAbove({ readers } as never, at)).toEqual(at);
  }, LONG);
});

describe('T-1658: a raid on a hold, from the hall', () => {
  const hall = (): ReturnType<typeof campHall> => campHall({ kinds: ['goblin_hold'], minDays: 1, squad: 'iron5-skilled' });
  const heard = (h: RaidHall, key: string): HeardPlace => (h.system() as unknown as { heard: Map<string, HeardPlace> }).heard.get(key)!;
  const stock = (h: RaidHall, type: string): number => h.w.readers.of<ItemsReader>('13').countAvailable({ type: registry.table('items').index(type) });
  const lay = (h: RaidHall, type: string, material: string, n: number): void => { h.w.spawnItem(type, material, h.w.index(42, 56, Z), n, 1); h.w.step(1); };

  it('takes ropes for a sneak, a keg for a storm, and says so before they go', () => {
    const h = hall();
    const place = h.camp('goblin_hold');
    const ask = (way: 'storm' | 'sneak' | 'scout') => { const c = h.reader().check(h.order({ place, way })); return [c.means, c.refusals.map((r) => r.reason).filter((r) => r === 'no_way_in')]; };
    expect(ask('sneak')).toEqual([undefined, ['no_way_in']]);
    expect(ask('storm')).toEqual(['axes', []]);
    expect(ask('scout')).toEqual([undefined, []]);
    lay(h, 'rope', 'flax_cloth', 2);
    lay(h, 'powder_keg', 'oak', 2);
    expect(ask('sneak')).toEqual(['ropes', []]);
    expect(ask('storm')).toEqual(['powder_keg', []]);
    h.ends({ outcome: 'won', standing: 0 });
    const kegs = stock(h, 'powder_keg');
    const renown = h.w.readers.of<{ renown(): number }>('18').renown();
    h.raid('goblin_hold');
    // The keg is gone, the hold is empty, and it is told once.
    expect(stock(h, 'powder_keg')).toBe(kegs - 1);
    expect(h.events.find((e) => e.type === 'PlaceSacked')).toMatchObject({ kind: 'goblin_hold', standing: 0, first: true });
    expect(h.w.readers.of<{ renown(): number }>('18').renown()).toBeGreaterThanOrEqual(renown + 10);
    expect(heard(h, place)).toMatchObject({ wary: true, taken: 1 });
    expect(h.reader().check(h.order({ place, way: 'sneak' })).refusals.map((r) => r.reason)).not.toContain('no_way_in');
    // Three years on they are back in it, and have brought things.
    const there = heard(h, place);
    there.goods = [];
    there.emptyUntil = h.w.game.tick + TICKS_PER_DAY;
    h.pass(2);
    expect(there.emptyUntil).toBeUndefined();
    expect(there.goods.length).toBeGreaterThan(0);
  }, LONG);

  it('has the hall\'s own artifact in its captain\'s hand, if one is away', () => {
    const h = hall();
    const place = heard(h, h.camp('goblin_hold'));
    const { core } = h.w.game.world.scheduler.byId('13') as ItemsSystem;
    const mine: EntityId = core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, 2, h.w.index(30, 30, Z), { road: 'inspired', how: 'made', crafterId: h.home[0]! });
    const mirebrow = (): ReturnType<ItemsReader['artifacts']>[number] => h.w.readers.of<ItemsReader>('13').artifacts().find((r) => r.name === 'Mirebrow')!;
    core.gainArtifact(mine, 'made');
    core.loseArtifact(mine, 'stolen');
    h.w.game.world.entities.destroy(mine);
    h.w.step(1);
    expect(artifactAway([mirebrow()])?.design.name).toBe('Mirebrow');
    const [own] = captainThing({ seed: 'x' } as never, place, 'captain', registry, 3, 0) as HeldGood[];
    place.goods = [own!];
    place.known = 'scouted';
    expect(h.reader().seenPlace(h.camp('goblin_hold'))!.carries).toBe('Mirebrow');
    expect(h.reader().seenPlace(h.camp('goblin_hold'))!.goods!.find((g) => g.what === 'artifact')!.art!.design.name).toBe('Mirebrow');
    // The party meets him with ours, and the place's own list keeps what is its own.
    const [carried] = withOurs(place.goods, [mirebrow()]);
    expect(carried!.art!.design.name).toBe('Mirebrow');
    expect(theirs([own!], [{ ...carried!, count: 1 }])[0]!.art!.design.name).toBe(own!.art!.design.name);
    expect(withOurs([own!], [])[0]).toEqual(own);
    h.ends({ outcome: 'won', standing: 0, takings: [{ ...carried!, count: 1 } as never] });
    h.raid('goblin_hold');
    expect(mirebrow().away).toBeUndefined();
    expect(mirebrow().held).toBe(true);
    expect(h.reader().seenPlace(h.camp('goblin_hold'))!.carries).toBeUndefined();
  }, LONG);
});
