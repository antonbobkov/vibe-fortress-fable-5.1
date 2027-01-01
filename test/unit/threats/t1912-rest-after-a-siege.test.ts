/** T-1912: after a siege no raid is warned of for ten days (18 § Schedule, After a siege); it waits, and is neither lost nor doubled. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C, createEntityStore, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import { RngStream } from '@core/rng';
import type { InitContext, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark/spec';
import { ThreatsSystem } from '@systems/threats';
import { SIEGE_REST_DAYS } from '@systems/threats/constants';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';

const registry = contentRegistry();
const D = TICKS_PER_DAY;
/** Day 1 of Spring, Year 5. */
const Y5 = 4 * DAYS_PER_YEAR * D;

/** The threats of a peril-4 valley alone in a flat world, its kinds all put off but what a test names. */
function valley(): {
  sys: ThreatsSystem; init: InitContext; due(kind: string, tick: number): void; entry(kind: string): ThreatScheduleEntry; day(tick: number): GameEvent[];
  siege(arrived: number): EntityId; over(id: EntityId, tick: number): void; warned: { day: number; cause: unknown }[]; clear(): void; reload(): void;
} {
  let sys = new ThreatsSystem({ spec: { peril: 4, traits: [] } as unknown as LocalMapSpec });
  const entities = createEntityStore();
  const own = new RngStream(1912);
  let sink: GameEvent[] = [];
  const calendar = { tick: 0 };
  const world = {
    entities, calendar, fortress: { wealthCached: 0, name: 'Test' }, emit: (e: GameEvent) => sink.push(e), rngFor: () => own, map: {}, services: {},
  } as unknown as World;
  const init = { rng: new RngStream(42), registry, world, register: { panel: () => {}, announcement: () => {} } } as unknown as InitContext;
  sys.init(init);
  const entry = (kind: string): ThreatScheduleEntry => (sys as unknown as { schedule: Map<string, ThreatScheduleEntry> }).schedule.get(kind)!;
  const warned: { day: number; cause: unknown }[] = [];
  const ctx = (tick: number): TickContext => ({ tick, world, registry, readers: { has: () => false }, emit: (e: GameEvent) => sink.push(e) }) as unknown as TickContext;
  const at = (tick: number, event: Record<string, unknown>): GameEvent[] => {
    sink = [];
    calendar.tick = tick;
    // Who is warned of is taken off again before he comes: only the days are looked at here.
    sys.handle(event as unknown as GameEvent, ctx(tick));
    for (const e of sink) if (e.type === 'ThreatWarning' && e['kind'] === 'raid') warned.push({ day: tick / D, cause: e['cause'] });
    return sink;
  };
  const it = {
    get sys() { return sys; }, init, entry, warned,
    due: (kind: string, tick: number): void => { entry(kind).nextTick = tick; },
    day: (tick: number) => at(tick, { type: 'DayPassed', dayOfSeason: 1, season: 0, year: 5 }),
    siege: (arrived: number): EntityId => {
      const id = entities.create('party');
      entities.add(id, C.Party, { civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: arrived, stateSince: arrived, loot: [], edge: 'n' } as unknown as Party);
      return id;
    },
    over: (id: EntityId, tick: number): void => {
      entities.add(id, C.Party, { ...entities.get(id, C.Party)!, state: 'gone' });
      at(tick, { type: 'RaidEnded', partyId: id, outcome: 'repelled' });
    },
    clear: (): void => {
      (sys as unknown as { pendingArrivals: unknown[] }).pendingArrivals = [];
      for (const kind of ['raid', 'siege']) entry(kind).pendingSpawnTick = 0;
    },
    reload: (): void => {
      const saved = structuredClone(sys.serialize());
      sys = new ThreatsSystem({ spec: { peril: 4, traits: [] } as unknown as LocalMapSpec });
      sys.init({ ...init, rng: new RngStream(7) });
      sys.deserialize(saved, init);
      expect(sys.serialize()).toEqual(saved);
    },
  };
  for (const kind of ['thief', 'bandits', 'ambush', 'raid', 'siege']) it.due(kind, Y5 + 900 * D);
  return it;
}

/** Plays days `from` to `to`, everybody who is warned of taken off again. */
function days(v: ReturnType<typeof valley>, from: number, to: number): void {
  for (let d = from; d <= to; d += 1) { v.day(Y5 + d * D); v.clear(); }
}
const first = Y5 / D;

describe('T-1912 a rest after a siege', () => {
  it('a raid due the day after a siege is warned of ten days after its end, once, and the next is rolled from there', () => {
    const v = valley();
    const siege = v.siege(Y5);
    v.due('raid', Y5 + 3 * D);
    v.over(siege, Y5 + 2 * D + 400);
    days(v, 3, 12);
    expect(v.warned).toEqual([]);
    expect(v.sys.reader().answer().rest).toBe(Y5 + (2 + SIEGE_REST_DAYS) * D + 400);
    // The ravens know the day (08 § Habits).
    expect(v.sys.reader().dueWithin(2)).toEqual([{ kind: 'raid', edge: 'n', tick: Y5 + 13 * D }]);
    v.reload();
    days(v, 13, 40);
    expect(v.warned.map((w) => w.day - first)).toEqual([13]);
    expect(v.entry('raid').nextTick).toBeGreaterThanOrEqual(Y5 + (13 + v.entry('raid').intervalMin) * D);
    expect(v.sys.reader().answer().rest).toBeUndefined();
    expect(v.sys.serialize().siegeRest).toBeUndefined();
  });

  it('a raid due later than that keeps its day', () => {
    const v = valley();
    v.over(v.siege(Y5), Y5 + D);
    v.due('raid', Y5 + 20 * D);
    days(v, 2, 25);
    expect(v.warned.map((w) => w.day - first)).toEqual([20]);
  });

  it('one owed for a camp waits too, and does not come on the day of the other', () => {
    const v = valley();
    v.over(v.siege(Y5), Y5 + D);
    v.due('raid', Y5 + 4 * D);
    const state = v.sys.serialize();
    v.sys.deserialize({ ...state, owed: [{ place: 'camp', size: 8, notBefore: Y5 + 2 * D }] }, v.init);
    days(v, 2, 30);
    expect(v.warned.map((w) => [w.day - first, w.cause])).toEqual([[11, undefined], [12, 'camp']]);
  });

  it('of a siege and a raid due on one day only the siege is warned of: the raid comes ten days after its coming', () => {
    const v = valley();
    v.day(Y5);
    v.due('raid', Y5 + 2 * D);
    v.due('siege', Y5 + 2 * D);
    expect(v.sys.reader().dueWithin(2).map((d) => d.kind)).toEqual(['siege']);
    // The raid fell due first, and both are overdue: so it is on the first of Spring, after a winter that shut the passes.
    v.due('raid', Y5 + D);
    expect(v.day(Y5 + 3 * D).filter((e) => e.type === 'ThreatWarning').map((e) => e['kind'])).toEqual(['siege']);
    v.clear();
    v.siege(Y5 + 4 * D);
    days(v, 4, 30);
    expect(v.warned.map((w) => w.day - first)).toEqual([4 + SIEGE_REST_DAYS]);
  });

  it('none comes in the first days of a siege; one shut in for good keeps nobody away', () => {
    const v = valley();
    v.siege(Y5);
    v.due('raid', Y5 + 2 * D);
    days(v, 1, 20);
    expect(v.warned.map((w) => w.day - first)).toEqual([SIEGE_REST_DAYS]);
  });
});
