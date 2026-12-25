/**
 * T-1655: the hall's raid on a camp (`02-systems/27-sorties.md` § The fight, *The camp*, *A people*): the ground, the watch and
 * the alarm, posts, the taken and the freed, and what is brought away.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import { PathingCore } from '@core/pathfinding';
import type { PocketInput, PocketResult } from '@core/pocket';
import { serializeJson } from '@core/serialize';
import { itemValue } from '@systems/items/value';
import { campCaptives, campHolders, stolenGoods } from '@systems/sorties/camp';
import { GARRISON_LEASH, hourOfFight } from '@systems/sorties/fight';
import { campGround } from '@systems/sorties/ground-camp';
import { packed, unpacked } from '@systems/sorties/record';
import { writeTale, type TaleFacts } from '@systems/sorties/tale';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';

const registry = contentRegistry();
const leather4 = sortieParty({ size: 4, skill: 'green', armour: 'leather' });
const leather7 = sortieParty({ size: 7, skill: 'green', armour: 'leather' });
const iron7 = sortieParty({ size: 7, skill: 'trained', armour: 'iron', hands: ['medic', 'handler'], mules: 2 });
const kinds = (r: PocketResult): string[] => r.moments.map((m) => m.kind);
const goblins = [{ species: 'gloam_captain', n: 1 }, { species: 'gloam_archer', n: 2 }, { species: 'gloam_warrior', n: 4 }];

describe('T-1655 the camp', () => {
  it('is the same ground for the same place, with two gaps, and every spot of it can be walked to', () => {
    for (let n = 0; n < 12; n += 1) {
      const ground = campGround({ seed: `camp ${n}` }, registry);
      const again = campGround({ seed: `camp ${n}` }, registry);
      expect([...again.map.kind]).toEqual([...ground.map.kind]);
      expect([again.posts, again.beds, again.gaps, again.spots]).toEqual([ground.posts, ground.beds, ground.gaps, ground.spots]);
      const pathing = new PathingCore(ground.map);
      const reached = (t: number): boolean => pathing.graph.passable(t, 'walker') && pathing.connectivity.reachable(ground.edge, t, 'walker');
      const { beds = [], gaps = [], byNight = [] } = ground;
      for (const t of [ground.camp, ground.goal, ...ground.way, ...byNight, ...ground.posts, ...beds, ...gaps, ...Object.values(ground.spots).flat()]) expect(reached(t), `camp ${n}, tile ${t}`).toBe(true);
      expect(gaps).toHaveLength(2);
      // A goblin camp at its largest is sixteen and a hexer: a bed for each.
      expect(new Set(beds).size).toBeGreaterThanOrEqual(17);
    }
  });

  it('has two on watch, the rest by the fire by day and in their tents by night, and nobody asleep where they are wary', () => {
    const at = (way: 'storm' | 'sneak', wary = false): string[] => campHolders(goblins, way, registry, { peril: 2, wary }).map((h) => (h.kind === 'raider' && h.at) || '');
    expect(at('storm')).toEqual(['fire', 'fire', 'fire', 'gap', 'gap', 'fire', 'fire']);
    expect(at('sneak')).toEqual(['bed', 'bed', 'bed', 'gap', 'gap', 'bed', 'bed']);
    // Twice the watch, but never more than half of them.
    expect(at('sneak', true)).toEqual(['fire', 'fire', 'fire', 'gap', 'gap', 'gap', 'fire']);
    // 18 § Hostile gear: a captain a tier above the rest, bandits in the poorest.
    expect(campHolders(goblins, 'storm', registry, { peril: 2 }).map((h) => h.kind === 'raider' && h.gearTier)).toEqual([3, 2, 2, 2, 2, 2, 2]);
    expect(campHolders([{ species: 'hillfolk_bandit', n: 1 }], 'storm', registry, { peril: 3 })[0]).toMatchObject({ gearTier: 0, role: 'warriors' });
    expect([hourOfFight(goblins, 'storm', registry), hourOfFight(goblins, 'sneak', registry)]).toEqual([6, 22]);
  });
});

describe('T-1655 a sneak', () => {
  const order = { way: 'sneak', first: ['captive', 'bar'], turnBack: 2 } as const;
  const sneaks = Array.from({ length: 12 }, (_, n) => new Pocket(sortieOnCamp(leather4, { kind: 'goblin_camp', strength: 6 }, n, order)).seal());

  it('nobody makes out lets the captive go, takes what it was sent for, and strikes no blow', () => {
    const unseen = sneaks.filter((r) => !r.seen);
    expect(unseen.length).toBeGreaterThan(0);
    for (const r of unseen) {
      expect([r.outcome, r.home.length, r.freed.length, r.holders.standing]).toEqual(['slipped_out', 4, 1, 6]);
      expect(r.takings[0]).toMatchObject({ good: 'bar', material: 'iron' });
      expect(kinds(r)).not.toContain('first_blood');
      expect(kinds(r)).not.toContain('alarm');
    }
  });

  it('comes to the narrow gap before the wide one', () => {
    for (let n = 0; n < 4; n += 1) {
      const input = sortieOnCamp(leather4, { kind: 'goblin_camp', strength: 6 }, n, order);
      const { way: wide, byNight: narrow = [] } = campGround({ seed: input.ground.seed }, registry);
      const pocket = new Pocket(input);
      const { map, movement } = pocket.game;
      const closest = [Infinity, Infinity];
      const last = [wide, narrow].map((w) => w.at(-1) as number);
      // Until they are at a gap; what follows leads through the camp.
      while (!pocket.done && Math.min(...closest) > 2) {
        pocket.runTo(pocket.ticks + 5);
        for (const row of input.party.rows) {
          if (row.kind !== 'creature' || !pocket.game.world.entities.alive(row.id)) continue;
          const at = movement.tileOf(row.id);
          last.forEach((t, k) => { closest[k] = Math.min(closest[k] as number, Math.max(Math.abs(map.xOf(at) - map.xOf(t)), Math.abs(map.yOf(at) - map.yOf(t)))); });
        }
      }
      expect((closest[0] as number) <= (closest[1] as number), `${n}: ${closest.join()}`).toBe(false);
    }
  });

  it('that is seen or heard raises the alarm, and the sleepers are up a little after it', () => {
    const seen = sneaks.filter((r) => r.seen);
    expect(seen.length).toBeGreaterThan(0);
    for (const r of seen) {
      const at = r.moments.find((m) => m.kind === 'alarm')?.at as number;
      expect(r.moments.find((m) => m.kind === 'seen')?.at).toBe(at);
      expect(r.moments.find((m) => m.kind === 'all_up')?.at ?? Infinity).toBeGreaterThan(at);
    }
  });
});

describe('T-1655 a people at their posts', () => {
  /** Fights lost or turned back by green dwarves in leather against far too many. */
  const inputs = Array.from({ length: 6 }, (_, n) => sortieOnCamp(leather7, { kind: 'goblin_camp', strength: 14 }, n, { turnBack: 2 }));
  const results = inputs.map((input) => new Pocket(input).seal());

  it('keep whom they fell: he is named with the cage he is in, as he is now, and what he has on lies there', () => {
    const taken = results.flatMap((r) => r.taken);
    expect(taken.length).toBeGreaterThan(2);
    results.forEach((r, n) => {
      expect(r.left).toEqual([]);
      expect(r.home.length + r.taken.length + r.dead.length).toBe(7);
      for (const t of r.taken) {
        expect(r.fates.find((f) => f.id === t.id)?.end).toBe('taken');
        expect(Object.keys(t.row.components)).toContain(C.Body.name);
        const row = (inputs[n] as PocketInput).party.rows.find((x) => x.id === t.id);
        const { weapon } = (row?.components[C.Equipment.name] ?? {}) as { weapon?: number };
        expect(r.things.find((x) => x.id === weapon)?.tile).toBeGreaterThan(0);
      }
      // Every thing that went is named once.
      const named = [...r.back.filter((b) => b.kind === 'item').map((b) => b.id), ...r.things.map((t) => t.id)].sort((a, b) => a - b);
      expect(named).toEqual((inputs[n] as PocketInput).party.rows.filter((x) => x.kind === 'item').map((x) => x.id));
    });
  });

  it('is told: who sits in their cage, who came out of it; and a save gives the same record back', () => {
    const facts: TaleFacts = { place: 'Gallows Camp', days: 3, way: 'ne', left: 0, went: 7, beasts: [], lost: false, nth: 0, seed: 'hall', name: () => 'Dorin' };
    const n = results.findIndex((r) => r.taken.length > 0);
    const [input, result] = [inputs[n] as PocketInput, results[n] as PocketResult];
    const kept = writeTale(input, result, facts, registry).find((l) => l.beat.startsWith('taken.'));
    for (const { id } of result.taken) expect(kept?.text).toContain((input.party.rows.find((x) => x.id === id)?.components['Creature'] as { name: string }).name.split(' ')[0]);
    expect(unpacked(JSON.parse(JSON.stringify(packed(input))) as ReturnType<typeof packed>)).toEqual(input);
    const out = sortieOnCamp(iron7, { kind: 'bandit_camp', strength: 4, goods: [], kin: [{ species: 'dwarf', who: 4242 }] }, 1);
    expect(writeTale(out, new Pocket(out).seal(), facts, registry).find((l) => l.beat === 'out.ours')?.text).toContain('Dorin');
  });

  it('go no farther than their leash after a party that leaves', () => {
    const pocket = new Pocket(inputs[0] as PocketInput);
    const { map, movement, world } = pocket.game;
    while (!pocket.done) {
      pocket.runTo(pocket.ticks + 5);
      if (pocket.broken) break;
      for (const id of world.entities.with(C.Hostile, C.Position)) {
        const h = world.entities.get(id, C.Hostile);
        if (h?.post === undefined || h.behaviorState === 'flee') continue;
        const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - map.xOf(movement.tileOf(id))), Math.abs(map.yOf(t) - map.yOf(movement.tileOf(id))));
        // A post moves at the alarm, by less than the camp is wide.
        expect(far(h.post.tile)).toBeLessThanOrEqual(GARRISON_LEASH + 12);
        expect(map.yOf(movement.tileOf(id))).toBeLessThan(40);
      }
    }
    expect(pocket.done || pocket.broken).toBe(true);
  });
});

describe('T-1655 what is brought away', () => {
  const inputs = Array.from({ length: 6 }, (_, n) => sortieOnCamp(iron7, { kind: 'goblin_camp', strength: 8 }, n));
  const results = inputs.map((input) => new Pocket(input).seal());

  it('a won camp gives up its captives, those of the party it had bound, and the arms of the fallen', () => {
    for (const r of results) {
      expect(r.outcome).toBe('won');
      expect(kinds(r)).toContain('broke');
      expect([r.taken.length, r.freed.length]).toEqual([0, 1]);
      expect(r.remains.find((g) => g.what === 'captive')?.count).toBe(0);
    }
    // Bronze is the gear of peril 2, and comes as bars.
    const arms = results.flatMap((r) => r.takings.filter((t) => t.material === 'bronze'));
    expect(arms.length).toBeGreaterThan(0);
    expect(new Set(arms.map((t) => t.good))).toEqual(new Set(['bar']));
  });

  it('stolen goods are things off the wagons, worth no more than was stolen, and what is left is less by what was taken', () => {
    const wares = stolenGoods(400, 'somewhere', registry);
    expect(stolenGoods(400, 'somewhere', registry)).toEqual(wares);
    const worth = wares.reduce((sum, w) => sum + w.count * itemValue(registry.table<{ id: string; value: number }>('materials').byId(w.material)?.value ?? 0, registry.table<{ id: string; mult: number }>('items').byId(w.good)?.mult ?? 0, 1, false, 1), 0);
    expect(worth).toBeLessThanOrEqual(400);
    expect(worth).toBeGreaterThan(300);
    const left = results.map((r) => r.remains.find((g) => g.what === 'stolen')?.count ?? 0);
    for (const n of left) expect(n).toBeGreaterThanOrEqual(0);
    expect(Math.min(...left)).toBeLessThan(400);
  });

  it('the beasts of the pen walk home behind a handler and not without one', () => {
    const input = sortieOnCamp(iron7, { kind: 'bandit_camp', strength: 4 }, 0);
    const cows = (r: PocketResult): number => r.takings.find((t) => t.good === 'cow')?.count ?? 0;
    expect(cows(new Pocket(input).seal())).toBe(1);
    const { works: _works, ...unmanned } = input.party;
    expect(cows(new Pocket({ ...input, party: unmanned }).seal())).toBe(0);
  });

  it('one of the hall\'s own in the cage is named when he is let out, and the record says who sat there', () => {
    const kin = [{ species: 'dwarf', who: 4242 }];
    const input = sortieOnCamp(iron7, { kind: 'bandit_camp', strength: 4, goods: [], kin }, 1);
    expect(input.captives).toEqual(kin);
    expect(new Pocket(input).seal().freed).toEqual(kin);
    const goods = [{ what: 'captive', count: 1, on: 'cage' }];
    const drawn = Array.from({ length: 40 }, (_, n) => campCaptives('goblin_camp', goods, `g${n}`)[0]?.species);
    expect(new Set(drawn)).toEqual(new Set(['dwarf', 'human']));
  });

  it('is the same fight from the same record, whole or in slices', () => {
    const input = JSON.parse(serializeJson(inputs[1])) as PocketInput;
    const pocket = new Pocket(input);
    while (!pocket.done) pocket.runTo(pocket.ticks + 37);
    expect(serializeJson(pocket.result())).toBe(serializeJson(results[1]));
  });
});
