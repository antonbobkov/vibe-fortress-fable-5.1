/**
 * T-1422: the mood and needs numbers of 10 and 15 at literal values. 15's tuning table against its
 * constants; the tiers and their productivity at the bounds; the caps of the mood formula; the
 * needs-met floor's margin; the need reliefs; the standing thoughts, read from their rows; the event
 * thoughts' values and reach; the sulks' targets.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag, type Needs } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { inTalkReach } from '@systems/dwarves/activities';
import { CRITICAL, WANT, type NeedName } from '@systems/dwarves/needs';
import type { MoraleReader } from '@systems/morale';
import * as M3 from '@systems/morale/constants';
import * as M1 from '@systems/morale/mood';
import { moodValue, productivity, tierOf } from '@systems/morale/mood';
import * as M2 from '@systems/morale/standing';
import { graceDaysOf, needTermOf, painTermOf, standingThoughts, tierRuleOf } from '@systems/morale/standing';
import { doSulk } from '@systems/morale/sulks';
import { baseValue, sees, SIGHT_TILES, type ThoughtDef } from '@systems/morale/thoughts';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../scenarios/test-world';
import { tuningConstants } from './system-constants';

const registry = contentRegistry();
const thoughts = registry.table<ThoughtDef>('thoughts');
const row = (id: string): ThoughtDef => thoughts.byId(id) as ThoughtDef;
const defs = new Map(thoughts.ids().map((id) => [id, row(id)]));

describe('T-1422 15 § Tuning constants mirror the constants', () => {
  it('every numeric row of 15 is its constant\'s value', () => {
    const rows = tuningConstants('02-systems/15-happiness-and-morale.md');
    expect(rows.length).toBeGreaterThanOrEqual(10);
    const values = { ...M1, ...M2, ...M3 } as unknown as Record<string, number>;
    for (const r of rows) expect([r.name, values[r.name]]).toEqual([r.name, r.value]);
  });
});

describe('T-1422 the mood tiers at their bounds (15 § Tiers and effects)', () => {
  it('Miserable < 20 ≤ Unhappy < 40 ≤ Fine < 65 ≤ Content < 85 ≤ Ecstatic, at 80/90/100/105/115%', () => {
    expect([0, 19, 20, 39, 40, 64, 65, 84, 85, 100].map(tierOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect([0, 1, 2, 3, 4].map((t) => productivity(t as 0))).toEqual([80, 90, 100, 105, 115]);
    expect([39, 40, 64, 65, 84, 85].map((v) => productivity(tierOf(v)))).toEqual([90, 100, 100, 105, 105, 115]);
  });

  it('the caps: positives 40, negatives 35, need pressure 20 on top of them', () => {
    expect(moodValue([{ value: 100 }], 0, 0)).toBe(95);
    // 55 + 30 − 35 (the negatives' cap) − 20 (the pressure's cap) = 30.
    expect(moodValue([{ value: 30 }, { value: -100, need: true }], 0, 0)).toBe(30);
    expect(moodValue([{ value: 30 }, { value: -10, need: true }], 0, 0)).toBe(65);
    // With no need neglected the floor is 20; a need's pressure lowers it point for point.
    expect(moodValue([{ value: -100 }], 0, -30)).toBe(20);
    expect(moodValue([{ value: -100 }, { value: -12, floor: true }], 0, -30)).toBe(8);
  });
});

/** A tick context over a real world whose readers 10, 13, 14 and 16 are the given stand-ins. */
function standingCtx(w: TestWorld, tick: number, stand: { unclothed?: boolean; thane?: EntityId; thaneTier?: number; bedroom?: boolean; bedAt?: number }): TickContext {
  const real = w.game.world.readers;
  const fakes: Record<string, unknown> = {
    '10': { isUnclothed: () => stand.unclothed === true, holder: () => stand.thane ?? 0, lingerers: () => [] },
    '13': { unburiedDead: () => false, isMiasma: () => false },
    '14': { bedroomOf: (id: EntityId) => (id === stand.thane ? 99 : stand.bedroom === true ? 98 : 0), room: () => ({ tier: stand.thaneTier ?? 0 }),
      get: (id: EntityId) => (id === 7 ? { footprint: [stand.bedAt ?? -1] } : undefined) },
  };
  const readers = { has: (id: string) => id !== '16' && (id in fakes || real.has(id)), of: (id: string) => fakes[id] ?? real.of(id), pathing: real.pathing };
  return { world: w.game.world, registry: w.game.registry, readers, tick } as unknown as TickContext;
}

function standing(_w: TestWorld, id: EntityId, ctx: TickContext): Record<string, number> {
  return Object.fromEntries(standingThoughts(id, ctx, new Set(), defs).map((t) => [t.id, t.value]));
}

function calmDwarf(w: TestWorld, needs: Partial<Needs> = {}): EntityId {
  const id = w.spawnDwarf({ at: w.index(10, 10, FLAT_TEST_SURFACE_Z) });
  w.game.world.entities.add(id, C.Needs, { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 0, purpose: 0, joy: 0, ...needs });
  return id;
}

describe('T-1422 the standing thoughts read their rows (15 § Thoughts; personality-and-thoughts.md)', () => {
  it('each need thought\'s threshold is 10\'s want threshold; the divisors and caps', () => {
    const terms = (['hungry', 'thirsty', 'tired', 'lonely', 'uncomfortable', 'restless', 'bored'] as const).map((id) => needTermOf(row(id)));
    expect(terms.map((t) => [t?.need, t?.threshold, t?.divisor, t?.limit])).toEqual([
      ['hunger', 50, 5, 10], ['thirst', 50, 5, 10], ['rest', 60, 5, 8], ['social', 50, 10, 5],
      ['comfort', 55, 10, 4], ['purpose', 60, 10, 4], ['joy', 60, 10, 4]]);
    for (const t of terms) expect(t?.threshold, t?.need).toBe(WANT[t?.need as NeedName]);
  });

  it('hunger at 75 is −5, at 100 −10; the needs-met floor holds while within half the way to critical (67.5)', () => {
    const w = new TestWorld({ seed: 't1422-hungry', world: 'flat-test', embark: 'none' });
    const id = calmDwarf(w, { hunger: 75 });
    expect(standing(w, id, standingCtx(w, 0, {}))['hungry']).toBe(-5);
    w.game.world.entities.add(id, C.Needs, { ...w.game.world.entities.get(id, C.Needs)!, hunger: 100, rest: 100 });
    expect(standing(w, id, standingCtx(w, 0, {}))).toMatchObject({ hungry: -10, tired: -8 });
    const margin = (hunger: number): boolean | undefined => {
      w.game.world.entities.add(id, C.Needs, { ...w.game.world.entities.get(id, C.Needs)!, hunger, rest: 0 });
      return standingThoughts(id, standingCtx(w, 0, {}), new Set(), defs).find((t) => t.id === 'hungry')?.withinMargin;
    };
    expect(CRITICAL.hunger).toBe(85);
    expect(margin(67)).toBe(true);
    expect(margin(68)).toBeUndefined();
  });

  it('the conditions: no bedroom −2 from day 14, unclothed −3, pain from 20 at −pain/10 down to −8, bedridden −6', () => {
    const w = new TestWorld({ seed: 't1422-conditions', world: 'flat-test', embark: 'none' });
    const id = calmDwarf(w);
    expect(graceDaysOf(row('no_bedroom'))).toBe(14);
    expect(standing(w, id, standingCtx(w, 14 * TICKS_PER_DAY - 1, {}))['no_bedroom']).toBeUndefined();
    expect(standing(w, id, standingCtx(w, 14 * TICKS_PER_DAY, {}))['no_bedroom']).toBe(-2);
    expect(standing(w, id, standingCtx(w, 14 * TICKS_PER_DAY, { bedroom: true }))['no_bedroom']).toBeUndefined();
    expect(standing(w, id, standingCtx(w, 0, { unclothed: true }))['unclothed']).toBe(-3);
    expect(painTermOf(row('in_pain'))).toEqual({ threshold: 20, divisor: 10, limit: 8 });
    const pain = (p: number): number | undefined => {
      w.game.world.entities.add(id, C.Body, { ...w.game.world.entities.get(id, C.Body)!, pain: p });
      return standing(w, id, standingCtx(w, 0, {}))['in_pain'];
    };
    expect([19, 20, 55, 80, 100].map(pain)).toEqual([undefined, -2, -5.5, -8, -8]);
    pain(0);
    w.game.world.entities.add(id, C.Patient, { hospitalZoneId: 0, bedId: 7, needs: [], admittedTick: 0 } as never);
    expect(standing(w, id, standingCtx(w, 0, { bedAt: w.index(10, 10, FLAT_TEST_SURFACE_Z) }))['bedridden']).toBe(-6);
    // T-1827: one who still lies where it fell has not left its bed.
    expect(standing(w, id, standingCtx(w, 0, { bedAt: w.index(50, 10, FLAT_TEST_SURFACE_Z) }))['bedridden']).toBeUndefined();
  });

  it('the Thane\'s hall: +2 at grand (4) and above, −1 at modest (1) and below, nothing between', () => {
    const tiers = ['bare', 'modest', 'decent', 'fine', 'grand', 'royal'];
    expect(tierRuleOf(row('thane_hall_grand'), tiers)).toEqual({ atLeast: true, tier: 4 });
    expect(tierRuleOf(row('thane_hall_bare'), tiers)).toEqual({ atLeast: false, tier: 1 });
    const w = new TestWorld({ seed: 't1422-thane', world: 'flat-test', embark: 'none' });
    const id = calmDwarf(w);
    const thane = calmDwarf(w);
    const hall = (tier: number): Record<string, number> => {
      const s = standing(w, id, standingCtx(w, 0, { thane, thaneTier: tier, bedroom: true }));
      return { ...(s['thane_hall_grand'] !== undefined ? { grand: s['thane_hall_grand'] } : {}), ...(s['thane_hall_bare'] !== undefined ? { bare: s['thane_hall_bare'] } : {}) };
    };
    expect([0, 1, 2, 3, 4, 5].map(hall)).toEqual([{ bare: -1 }, { bare: -1 }, {}, {}, { grand: 2 }, { grand: 2 }]);
  });
});

describe('T-1422 the event thoughts\' values (personality-and-thoughts.md)', () => {
  it('healed: 5 and 2 a hospital tier above bare; eased 8, halved to 4 within the week', () => {
    const healed = (tier: number): number => baseValue(row('healed'), { type: 'PatientHealed', hospitalTier: tier } as unknown as GameEvent);
    expect([0, 1, 2, 3, 4, 5].map(healed)).toEqual([5, 7, 9, 11, 13, 15]);
    expect(baseValue(row('eased'), { type: 'DraughtDrunk' } as unknown as GameEvent)).toBe(8);
    expect(baseValue(row('eased'), { type: 'DraughtDrunk', again: true } as unknown as GameEvent)).toBe(4);
  });
});

/** A move event of `id` to `to`, handled by 15 at the next step. */
function moveTo(w: TestWorld, id: EntityId, to: TileIndex): void {
  const p = w.game.world.entities.get(id, C.Position)!;
  w.game.world.emit({ type: 'EntitiesMoved', moves: [[id, w.index(p.x, p.y, p.z), to]] } as unknown as GameEvent);
  w.step(1);
}

function has(w: TestWorld, id: EntityId, thought: string): number {
  return w.readers.of<MoraleReader>('15').thoughts(id).filter((t) => t.id === thought).length;
}

describe('T-1422 the sky and the statue', () => {
  it('saw_sunlight on reaching the open air after 7 days underground, not after 6', () => {
    const w = new TestWorld({ seed: 't1422-sunlight', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const outside = w.index(12, 12, FLAT_TEST_SURFACE_Z);
    const days = (id: EntityId, n: number): void => { w.game.world.entities.add(id, C.Brain, { ...w.game.world.entities.get(id, C.Brain)!, daysUnderground: n }); };
    const six = calmDwarf(w);
    const seven = calmDwarf(w);
    days(six, 6);
    days(seven, 7);
    moveTo(w, six, outside);
    moveTo(w, seven, outside);
    expect(has(w, six, 'saw_sunlight')).toBe(0);
    expect(has(w, seven, 'saw_sunlight')).toBe(1);
  });

  it('admired_statue: a statue of fine quality within 1 tile, once a season; not at 2 tiles, not a common one', () => {
    const w = new TestWorld({ seed: 't1422-statue', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const statue = (x: number, quality: number): void => {
      const item = w.spawnItem('statue', 'granite', w.index(x, 30, Z), 1, quality);
      w.build('statue', w.index(x, 20, Z), 'granite', 0, item);
    };
    statue(20, 2);
    statue(40, 1);
    const near = calmDwarf(w);
    const far = calmDwarf(w);
    const common = calmDwarf(w);
    moveTo(w, near, w.index(21, 21, Z));
    moveTo(w, far, w.index(22, 20, Z));
    moveTo(w, common, w.index(41, 20, Z));
    expect([has(w, near, 'admired_statue'), has(w, far, 'admired_statue'), has(w, common, 'admired_statue')]).toEqual([1, 0, 0]);
    moveTo(w, near, w.index(19, 19, Z));
    expect(has(w, near, 'admired_statue')).toBe(1);
  });
});

describe('T-1422 reach: a talk within 2 tiles, a witness within 8', () => {
  it('Chebyshev 2 on one level for a talk; 8 with a line of sight for a witness', () => {
    const w = new TestWorld({ seed: 't1422-reach', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const ctx = { world: w.game.world, registry: w.game.registry, readers: w.game.world.readers } as unknown as TickContext;
    const a = w.index(30, 30, Z);
    expect(inTalkReach(ctx, a, w.index(32, 32, Z))).toBe(true);
    expect(inTalkReach(ctx, a, w.index(33, 30, Z))).toBe(false);
    expect(inTalkReach(ctx, a, w.index(31, 30, Z + 1))).toBe(false);
    expect(SIGHT_TILES).toBe(8);
    const id = w.spawnDwarf({ at: a });
    expect(sees(ctx, id, w.index(38, 30, Z), SIGHT_TILES)).toBe(true);
    expect(sees(ctx, id, w.index(39, 30, Z), SIGHT_TILES)).toBe(false);
  });
});

describe('T-1422 the sulks\' targets (15 § Sulks)', () => {
  function ctxOf(w: TestWorld): TickContext {
    const world = w.game.world;
    return { world, registry: world.registry, readers: world.readers, tick: w.tick, jobs: world.services.jobs, emit: (e: GameEvent) => world.emit(e) } as unknown as TickContext;
  }

  it('a day off lasts a day; a hoard takes a craft no one owns; a break takes a chair, table or cabinet of common quality or worse', () => {
    const w = new TestWorld({ seed: 't1422-sulks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const off = new Map<EntityId, number>();
    doSulk('day_off', id, ctxOf(w), off);
    expect(off.get(id)).toBe(w.tick + TICKS_PER_DAY);

    w.spawnItem('log', 'oak', w.index(21, 20, Z));
    const amulet = w.spawnItem('amulet', 'granite', w.index(25, 20, Z));
    expect(doSulk('hoard', id, ctxOf(w), off)).toEqual({ itemId: amulet });

    const chair = (x: number, quality: number): EntityId => {
      const item = w.spawnItem('chair', 'granite', w.index(x, 40, Z), 1, quality);
      return w.build('chair', w.index(x, 22, Z), 'granite', 0, item);
    };
    chair(21, 2);
    const common = chair(26, 1);
    expect(doSulk('break', id, ctxOf(w), off)).toEqual({ buildingId: common });
    const poor = chair(24, 0);
    expect(doSulk('break', id, ctxOf(w), off)).toEqual({ buildingId: poor });
  });

  it('a hoard takes nothing of the merchants, off a table or out of a robber\'s arms, and one ring out of a stack', () => {
    const w = new TestWorld({ seed: 't1422-hoard', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const { entities } = w.game.world;
    const off = new Map<EntityId, number>();
    const mark = (item: EntityId, flag: number): void => { const it = entities.get(item, C.Item)!; entities.add(item, C.Item, { ...it, flags: it.flags | flag }); };
    mark(w.spawnItem('ring', 'silver', w.index(21, 20, Z)), ItemFlag.Merchant);
    mark(w.spawnItem('mug', 'granite', w.index(20, 21, Z)), ItemFlag.Installed);
    w.items.attachToCarrier(w.spawnItem('crown', 'gold', w.index(22, 20, Z)), w.spawnCreature('gloam_warrior', w.index(22, 20, Z), 'hostile:gloam'));
    expect(doSulk('hoard', id, ctxOf(w), off)).toEqual({});
    const rings = w.spawnItem('ring', 'copper', w.index(26, 20, Z), 4);
    const { itemId } = doSulk('hoard', id, ctxOf(w), off) as { itemId: EntityId };
    expect(entities.get(itemId, C.Item)).toMatchObject({ count: 1, ownerId: id });
    expect(entities.get(rings, C.Item)).toMatchObject({ count: 3, ownerId: 0 });
  });
});

describe('T-1422 the need reliefs (10 § Needs)', () => {
  /** How far `need` falls in the tick `event` is raised for the dwarf, from 100. */
  function relief(seed: string, need: 'hunger' | 'thirst', event: string, setup: (w: TestWorld) => void): number {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const id = w.spawnDwarf({ at: w.index(12, 12, FLAT_TEST_SURFACE_Z) });
    setup(w);
    w.setNeed(id, need, 100);
    for (let tick = 0; tick < 400; tick += 1) {
      const before = w.game.world.entities.get(id, C.Needs)![need];
      w.step(1);
      if (w.events(event as never).some((e) => e['id'] === id)) return before - w.game.world.entities.get(id, C.Needs)![need];
    }
    throw new Error(`no ${event}`);
  }
  const Z = FLAT_TEST_SURFACE_Z;

  it('a meal relieves hunger 100, raw food 70', () => {
    expect(relief('t1422-meal', 'hunger', 'MealEaten', (w) => { w.spawnItem('easy_meal', 'dimcap', w.index(13, 12, Z)); })).toBeCloseTo(100, 0);
    expect(relief('t1422-raw', 'hunger', 'MealEaten', (w) => { w.spawnItem('plant_food', 'dimcap', w.index(13, 12, Z)); })).toBeCloseTo(70, 0);
  });

  it('a drink of alcohol relieves thirst 100, water 80', () => {
    expect(relief('t1422-ale', 'thirst', 'DrankAlcohol', (w) => { w.spawnItem('drink', 'ale', w.index(13, 12, Z), 2); })).toBeCloseTo(100, 0);
    expect(relief('t1422-water', 'thirst', 'DrankWater', (w) => { w.setFluid(w.index(13, 12, Z), 1, 'water'); })).toBeCloseTo(80, 0);
  });
});

describe('T-1422 comfort: a sit in a decent room relieves 40', () => {
  it('a chair in a decent dining hall: Sat at tier 2 or more, comfort down 40', () => {
    const w = new TestWorld({ seed: 't1422-sit', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = 25;
    w.digRoom(30, 30, Z, 4, 4);
    const tiles: TileIndex[] = [];
    for (let y = 29; y <= 34; y += 1) for (let x = 29; x <= 34; x += 1) w.discover(w.index(x, y, Z));
    for (let y = 30; y <= 33; y += 1) for (let x = 30; x <= 33; x += 1) tiles.push(w.index(x, y, Z));
    const engravings = (w.game.world.scheduler.byId('03') as TerrainSystem).core.engravings;
    for (const t of tiles) {
      w.map.setFlag(t, TileFlag.Smoothed, true);
      w.map.setFlag(t, TileFlag.Engraved, true);
      engravings.set(t, { quality: 5, engraverId: 0, motif: 0 });
    }
    w.build('table', w.index(31, 31, Z), 'granite');
    w.build('chair', w.index(32, 31, Z), 'granite');
    const zone = w.zone('dining_hall', tiles);
    expect(w.readers.of<BuildingsReader>('14').roomScore(zone)?.tier).toBeGreaterThanOrEqual(2);
    const id = w.spawnDwarf({ at: w.index(30, 30, Z) });
    w.game.world.entities.add(id, C.Needs, { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 100, purpose: 0, joy: 0 });
    for (let tick = 0; tick < 600; tick += 1) {
      const before = w.game.world.entities.get(id, C.Needs)!.comfort;
      w.step(1);
      const sat = w.events('Sat').find((e) => e['id'] === id);
      if (sat !== undefined) {
        expect(sat['roomTier']).toBeGreaterThanOrEqual(2);
        expect(before - w.game.world.entities.get(id, C.Needs)!.comfort).toBeCloseTo(40, 0);
        return;
      }
    }
    throw new Error('no Sat');
  });
});
