/**
 * T-802: peril grows with renown (18 § Schedule peril). Renown at each multiple of
 * RENOWN_PERIL_STEP reads the schedule one peril higher, and a step is kept whatever renown does
 * afterwards; peril 4 has nothing above it and a region of peril 0 never steps (T-1565).
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { createEntityStore } from '@core/components';
import type { GameEvent } from '@core/events';
import { RngStream } from '@core/rng';
import type { InitContext, TickContext } from '@core/system';
import type { World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark/spec';
import { ThreatsSystem } from '@systems/threats';
import { RENOWN_GOODS_DIVISOR, RENOWN_PERIL_STEP, RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { calculatePartyComposition } from '@systems/threats/parties';
import type { ThreatsReader } from '@systems/threats/reader';
import { attentionText } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { FLAT_TEST_LAYERS, FLAT_TEST_SPEC, HeadlessGame } from '@app/headless';
import type { ItemsReader } from '@systems/items/reader';
import { TestWorld } from '../../scenarios/test-world';
import {
  applyScheduleStep,
  earliestTickFromRow,
  initScheduleAtEmbark,
  nextRenownStep,
  renownForNextStep,
  type ThreatScheduleEntry,
} from '@systems/threats/schedule';

const registry = contentRegistry();
const YEAR = DAYS_PER_YEAR * TICKS_PER_DAY;
/** Day 1 of Spring, Year 4. */
const Y4 = 3 * YEAR;

describe('T-802 the schedule peril steps with renown', () => {
  it('steps at each multiple of RENOWN_PERIL_STEP, up to peril 4', () => {
    expect(RENOWN_PERIL_STEP).toBe(60);
    expect(nextRenownStep(2, [], 59.9, 0)).toBe(0);
    expect(nextRenownStep(2, [], 60, 0)).toBe(1);
    expect(nextRenownStep(2, [], 119, 0)).toBe(1);
    expect(nextRenownStep(2, [], 120, 0)).toBe(2);
    expect(nextRenownStep(1, [], 200, 0)).toBe(3);
    expect(nextRenownStep(3, [], 200, 0)).toBe(1);
    expect(nextRenownStep(4, [], 200, 0)).toBe(0);
    // A region of peril 0 never steps, a serene vale or not.
    expect(nextRenownStep(0, [], 200, 0)).toBe(0);
    expect(nextRenownStep(0, ['serene_vale'], 200, 0)).toBe(0);
  });

  it('keeps a step however far renown falls afterwards', () => {
    expect(nextRenownStep(2, [], 0, 1)).toBe(1);
    expect(nextRenownStep(2, [], 5, 2)).toBe(2);
    expect(nextRenownStep(2, [], 130, 1)).toBe(2);
    expect(nextRenownStep(3, [], 0, 5)).toBe(1);
  });

  it('names the renown of the next step, or none', () => {
    expect(renownForNextStep(2, [], 0)).toBe(60);
    expect(renownForNextStep(2, [], 1)).toBe(120);
    expect(renownForNextStep(2, [], 2)).toBeNull();
    expect(renownForNextStep(3, [], 1)).toBeNull();
    expect(renownForNextStep(4, [], 0)).toBeNull();
    expect(renownForNextStep(0, ['serene_vale'], 0)).toBeNull();
  });
});

describe('T-802 a step moves the schedule to the next peril\'s rows', () => {
  const p2 = (): Map<string, ThreatScheduleEntry> => initScheduleAtEmbark(registry, 2, [], new RngStream(802));

  it('at embark the schedule is the region\'s, as before', () => {
    const a = p2();
    expect(a.get('siege')?.earliestTick).toBe(-1);
    expect(a.get('raid')?.max).toBe(16);
    expect([...a.values()].every((e) => e.peril === 2)).toBe(true);
  });

  it('a siege becomes possible from today; a raid keeps its date and next roll and takes peril 3\'s interval and sizes', () => {
    const s = p2();
    const raid = { ...s.get('raid')! };
    applyScheduleStep(s, registry, 3, [], Y4 + 5 * TICKS_PER_DAY, new RngStream(1));
    const siege = s.get('siege')!;
    expect(siege.peril).toBe(3);
    // Peril 3's sieges come from Spring, Year 3: already past, so from today.
    expect(siege.earliestTick).toBe(Y4 + 5 * TICKS_PER_DAY);
    expect(siege.nextTick).toBeGreaterThan(siege.earliestTick);
    expect(siege.nextTick).toBeLessThanOrEqual(siege.earliestTick + 20 * TICKS_PER_DAY);
    expect([siege.base, siege.max, siege.intervalMin, siege.intervalMax]).toEqual([14, 32, 224, 336]);
    const r = s.get('raid')!;
    expect(r.earliestTick).toBe(raid.earliestTick);
    expect(r.nextTick).toBe(raid.nextTick);
    expect([r.base, r.max, r.intervalMin, r.intervalMax]).toEqual([8, 20, 56, 112]);
    expect(s.get('ambush')?.max).toBe(8);
  });

  it('a kind not yet possible that the higher row allows sooner comes sooner; a fall stops a siege and keeps its next roll', () => {
    const s = p2();
    // In Autumn of Year 1 a peril 2 raid is not yet possible (Spring, Year 2); peril 3's are, from Autumn, Year 1.
    const autumnY1 = earliestTickFromRow({ year: 1, season: 2 });
    applyScheduleStep(s, registry, 3, [], autumnY1, new RngStream(2));
    expect(s.get('raid')?.earliestTick).toBe(autumnY1);
    expect(s.get('raid')?.nextTick).toBeLessThanOrEqual(autumnY1 + 20 * TICKS_PER_DAY);

    const later = p2();
    applyScheduleStep(later, registry, 3, [], Y4, new RngStream(3));
    const siege = later.get('siege')!;
    siege.nextTick = Y4 + 250 * TICKS_PER_DAY; // a siege came, and the next is far off
    applyScheduleStep(later, registry, 2, [], Y4 + 30 * TICKS_PER_DAY, new RngStream(4));
    expect(siege.earliestTick).toBe(-1);
    expect(siege.nextTick).toBe(Y4 + 250 * TICKS_PER_DAY);
    expect(later.get('raid')?.max).toBe(16);
    // A rise soon after does not bring the next siege sooner than it was due.
    applyScheduleStep(later, registry, 3, [], Y4 + 40 * TICKS_PER_DAY, new RngStream(5));
    expect(siege.earliestTick).toBe(Y4 + 40 * TICKS_PER_DAY);
    expect(siege.nextTick).toBe(Y4 + 250 * TICKS_PER_DAY);
  });

  it('a siege read at peril 3 has peril 3\'s trollkin and hexers', () => {
    const ofRole = (peril: number, role: string): number =>
      calculatePartyComposition('siege', 30, 65, peril, false, 4).filter((m) => m.role === role || m.species === role).length;
    expect(ofRole(3, 'trollkin')).toBe(6);
    expect(ofRole(3, 'hexer')).toBe(2);
  });
});

describe('T-802 the Threats panel says what renown does to the schedule', () => {
  const strings = new Strings(registry);
  const reader = (now: number, at: number | null): ThreatsReader =>
    ({ schedulePeril: () => now, nextPerilRenown: () => at }) as unknown as ThreatsReader;

  it('names the next step, the step taken, both, or neither', () => {
    expect(attentionText(strings, 2, reader(2, 60))).toBe('Wealth and population draw attention: at renown 60, the goblins come as at peril 3.');
    expect(attentionText(strings, 2, reader(3, 120))).toBe('Wealth and population have drawn the goblins: they come as at peril 3, and at renown 120 as at peril 4.');
    expect(attentionText(strings, 3, reader(4, null))).toBe('Wealth and population have drawn the goblins: they come as at peril 4.');
    expect(attentionText(strings, 4, reader(4, null))).toBe('Wealth and population draw attention.');
    expect(attentionText(strings, 4, null)).toBe('Wealth and population draw attention.');
    expect(attentionText(strings, 0, reader(0, null))).toBe('A quiet region: no armed party comes here, whatever the hall is worth.');
    expect(attentionText(strings, 0, reader(0, null), "one goblin raid for Ash's Knuckle, not before Day 23 of Summer"))
      .toBe("A quiet region: no armed party comes here but the one we have called upon ourselves: one goblin raid for Ash's Knuckle, not before Day 23 of Summer.");
  });

  it('the rise is an alert naming the peril', () => {
    expect(strings.get('announce.peril_rose', { peril: 3 })).toBe(
      'Word of the fortress\'s riches has spread. The goblins will come as they do at peril 3: more often, and more of them.');
  });
});

describe('T-802 a stepped fortress', () => {
  it('a peril-2 fortress whose gems lift renown past 60 reads peril 3 on that day, and says so once', () => {
    const spec = { ...FLAT_TEST_SPEC, peril: 2, traits: [] } as LocalMapSpec;
    const w = new TestWorld({ seed: 't802-stepped', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec,
      systems: HeadlessGame.standardSystems(spec, FLAT_TEST_LAYERS) });
    const threats = w.readers.of<ThreatsReader>('18');
    const items = w.readers.of<ItemsReader>('13');
    w.spawnDwarf({ at: w.index(10, 10, 32) });
    w.step(TICKS_PER_DAY + 1);
    expect(threats.schedulePeril()).toBe(2);
    expect(threats.schedulePreview()['siege']).toBeNull();
    // Renown is a season's mean (18 § Renown): goods worth four times the step bring it there in days.
    const goods = (): number => items.portableWealth(RENOWN_PORTABLE_CAP).goods;
    for (let n = 0; goods() < 4 * 62 * RENOWN_GOODS_DIVISOR && n < 400; n += 1) w.spawnItem('cut_gem', 'diamond', w.index(4 + (n % 30), 14 + Math.floor(n / 30), 32), 5);
    expect(goods()).toBeGreaterThanOrEqual(4 * 62 * RENOWN_GOODS_DIVISOR);
    let days = 0;
    for (; days < 20 && threats.schedulePeril() === 2; days += 1) {
      expect(threats.renown()).toBeLessThan(60);
      w.step(TICKS_PER_DAY);
    }
    expect(days).toBeGreaterThan(1);
    expect(threats.renown()).toBeGreaterThanOrEqual(60);
    expect(threats.schedulePeril()).toBe(3);
    expect(threats.schedulePreview()['siege']).not.toBeNull();
    // The line goes out with the next tick's events, once: a later day does not repeat it.
    w.step(TICKS_PER_DAY);
    expect(w.events('PerilRose').map((e) => e['peril'])).toEqual([3]);
  });
});

describe('T-802 the threats system steps on DayPassed', () => {
  const make = (peril: number, traits: string[], wealth: number): {
    sys: ThreatsSystem; events: GameEvent[]; day: (tick: number) => void; init: InitContext; fortress: { wealthCached: number };
  } => {
    const sys = new ThreatsSystem({ spec: { peril, traits } as unknown as LocalMapSpec });
    const events: GameEvent[] = [];
    const entities = createEntityStore();
    const beasts = new RngStream(1569);
    const fortress = { wealthCached: wealth, name: 'TestFort' };
    const world = {
      entities,
      fortress,
      emit: (e: GameEvent) => events.push(e),
      // T-1569: the great beasts roll on a stream of their own.
      rngFor: () => beasts,
      map: { w: 48, h: 48, columnSurfaceZ: () => 32, index: (x: number, y: number, z: number) => (z * 48 + y) * 48 + x, kindAt: () => 1, fluidLevelAt: () => 0, buildingAtTile: () => 0, hasFlag: () => false },
      services: { spawn: { creature: () => entities.create('creature'), item: () => entities.create('item') } },
    } as unknown as World;
    const init = { rng: new RngStream(42), registry, world, register: { panel: () => {}, announcement: () => {} } } as unknown as InitContext;
    sys.init(init);
    const day = (tick: number): void => {
      const ctx = { tick, world, registry, readers: { has: () => false }, emit: (e: GameEvent) => events.push(e) } as unknown as TickContext;
      sys.handle({ type: 'DayPassed', dayOfSeason: 1, season: 0, year: 4 }, ctx);
    };
    return { sys, events, day, init, fortress };
  };

  it('a renown of 60 at peril 2 announces the rise, reads peril 3 and previews sieges; a load keeps it', () => {
    const { sys, events, day, init, fortress } = make(2, [], 59 * RENOWN_GOODS_DIVISOR);
    day(Y4);
    expect(sys.reader().schedulePeril()).toBe(2);
    expect(sys.reader().nextPerilRenown()).toBe(60);
    expect(sys.reader().schedulePreview()['siege']).toBeNull();
    // Renown is a season's mean (18 § Renown): a day of 100 lifts a mean of 59 past 60.
    fortress.wealthCached = 100 * RENOWN_GOODS_DIVISOR;
    day(Y4 + TICKS_PER_DAY);
    expect(sys.reader().renown()).toBeGreaterThanOrEqual(60);
    expect(sys.reader().renown()).toBeLessThan(70);
    expect(events.filter((e) => e.type === 'PerilRose')).toEqual([{ type: 'PerilRose', peril: 3 }]);
    expect(sys.reader().schedulePeril()).toBe(3);
    expect(sys.reader().nextPerilRenown()).toBe(120);
    expect(sys.reader().schedulePreview()['siege']).toEqual({ season: 'spring', year: 4 });

    const saved = sys.serialize();
    expect(saved.renownStep).toBe(1);
    const restored = new ThreatsSystem({ spec: { peril: 2, traits: [] } as unknown as LocalMapSpec });
    restored.init({ ...init, rng: new RngStream(7) });
    restored.deserialize(saved, init);
    expect(restored.reader().schedulePeril()).toBe(3);
    expect(restored.serialize()).toEqual(saved);
    const raid = (restored as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule.get('raid');
    expect(raid?.max).toBe(20);

    // A fall to 10 keeps the step and the siege, and says nothing more.
    const siegeNext = (sys as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule.get('siege')?.nextTick;
    fortress.wealthCached = 10 * RENOWN_GOODS_DIVISOR;
    day(Y4 + 2 * TICKS_PER_DAY);
    expect(sys.reader().schedulePeril()).toBe(3);
    expect(sys.reader().schedulePreview()['siege']).toEqual({ season: 'spring', year: 4 });
    expect((sys as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule.get('siege')?.nextTick).toBe(siegeNext);
    expect(events.filter((e) => e.type === 'PerilRose')).toHaveLength(1);
    expect(sys.serialize().renownStep).toBe(1);
  });

  it('peril 0, a serene vale and peril 4 do not step', () => {
    for (const [peril, traits] of [[0, []], [0, ['serene_vale']], [4, []]] as const) {
      const { sys, events, day } = make(peril, [...traits], 200 * RENOWN_GOODS_DIVISOR);
      day(Y4);
      expect(sys.reader().schedulePeril()).toBe(peril);
      expect(sys.reader().nextPerilRenown()).toBeNull();
      expect(events.filter((e) => e.type === 'PerilRose')).toHaveLength(0);
    }
  });

  it('T-1565: ten rich years at peril 0 bring thieves and nothing else', () => {
    const { sys, events, day } = make(0, [], 200 * RENOWN_GOODS_DIVISOR);
    const schedule = (sys as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule;
    const due = new Map([...schedule].map(([k, e]) => [k, e.nextTick]));
    for (let d = 0; d < 10 * DAYS_PER_YEAR; d += 1) day(d * TICKS_PER_DAY);
    expect(sys.reader().renown()).toBeGreaterThan(120);
    expect([...schedule].filter(([k, e]) => e.nextTick !== due.get(k)).map(([k]) => k)).toEqual(['thief']);
    expect(events.filter((e) => e.type === 'ThreatWarning')).toEqual([]);
  });

  it('T-1565: a peril-0 save with a step, bandits and a warned raid loads as a quiet hall', () => {
    const { sys, init } = make(0, [], 0);
    const old = sys.serialize();
    old.renownStep = 2;
    old.schedule = old.schedule.map(([k, e]) => [k, { ...e, earliestTick: Y4, nextTick: Y4, pendingSpawnTick: k === 'raid' ? Y4 + 1 : 0 }]);
    const arrival = { civ: 'gloam', size: 1, arrivalTick: Y4 + 1, edge: 'n', warningEmitted: true } as const;
    old.pendingArrivals = [{ ...arrival, kind: 'raid' }, { ...arrival, kind: 'thief' }];
    const loaded = new ThreatsSystem({ spec: { peril: 0, traits: [] } as unknown as LocalMapSpec });
    loaded.init({ ...init, rng: new RngStream(7) });
    loaded.deserialize(old, init);
    expect(loaded.reader().schedulePeril()).toBe(0);
    expect(Object.entries(loaded.reader().schedulePreview()).filter(([, v]) => v !== null).map(([k]) => k)).toEqual(['thief']);
    const saved = loaded.serialize();
    expect(saved.renownStep).toBeUndefined();
    expect(saved.pendingArrivals?.map((a) => a.kind)).toEqual(['thief']);
  });

  it('a siege read by a peril 2 region never comes in winter, the passes being closed', () => {
    const { sys, events, day } = make(2, [], 70 * RENOWN_GOODS_DIVISOR);
    day(Y4);
    const siege = (sys as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule.get('siege')!;
    const winter = Y4 + 3 * 28 * TICKS_PER_DAY;
    siege.nextTick = winter;
    day(winter);
    expect(events.filter((e) => e.type === 'ThreatWarning' && (e as { kind?: string }).kind === 'siege')).toHaveLength(0);
    day(Y4 + YEAR);
    expect(events.filter((e) => e.type === 'ThreatWarning' && (e as { kind?: string }).kind === 'siege')).toHaveLength(1);
  });
});
