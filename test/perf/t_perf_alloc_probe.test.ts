/**
 * NOT FOR MASTER: the t-perf-alloc audit's probe (2026-12-22). Every system's time against
 * `performance-budget.md`'s allocations, on the timing suite's fixtures, the reference fortress, the late
 * siege, and the late years of three-year seeds.
 *
 *   PROBE_CASE=fixtures  (cases may be joined: fixtures,years) each saved fixture (`PROBE_FIXTURES`, default played,furniture,scripted,siege) loaded,
 *                        200 ticks, then `PROBE_TICKS` (2,000) timed; `PROBE_PASSES` (2) interleaved passes.
 *   PROBE_CASE=years     each seed of `PROBE_SEEDS` played as the sweep plays it to day `PROBE_END` (336), the
 *                        systems timed by `PROBE_WINDOW_DAYS` (28) day windows; saves at days `PROBE_SAVE_DAYS` and
 *                        300 ticks after each party's arrival in year 3, to out/perf-alloc/.
 *   PROBE_CASE=profile   `PROBE_SAVE` loaded, 200 ticks, then `PROBE_TICKS` profiled; each system's functions by
 *                        total time (the samples under the system's own source folder), `PROBE_TOP` (25) each.
 *
 * Each system's figure is its `tick` (as the scheduler's stats and the timing suite count it); its event
 * handlers are listed apart (`on`), and the connectivity pass is 22. Output: `perf_alloc:` JSON lines.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { cpus } from 'node:os';
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C, type Room, type Zone } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { BuildingStore } from '@systems/buildings/build';
import { RoomStore } from '@systems/buildings/rooms';
import { ZoneStore } from '@systems/buildings/zones';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const CASE = process.env['PROBE_CASE'] ?? '';
const TICKS = Number(process.env['PROBE_TICKS'] ?? 2_000);
const PASSES = Number(process.env['PROBE_PASSES'] ?? 2);
const OUT = 'out/perf-alloc';
const FIXTURE_PATHS: Record<string, string> = {
  played: 'test/fixtures/played-fortress.deepholm',
  furniture: 'test/fixtures/reference-fortress-furniture.deepholm',
  scripted: 'test/fixtures/reference-fortress.deepholm',
  siege: 'test/fixtures/siege-late-p4.deepholm',
  halls: 'test/fixtures/played-halls.deepholm',
  'p4-1': 'test/fixtures/perf-1435/three-years-p4-1-day300.deepholm',
  'p2-3': 'test/fixtures/perf-1435/three-years-p2-3-day300.deepholm',
};

// T-1435 A/B (PROBE_AB=1): 'old' puts master 948232b01's scanning readers back on the prototypes, 'new' the kept ones.
const KEPT = {
  byType: BuildingStore.prototype.byType,
  roomZones: RoomStore.prototype.roomZones,
  hearthHallTiles: RoomStore.prototype.hearthHallTiles,
  hearthHallTier: RoomStore.prototype.hearthHallTier,
  zonesAt: ZoneStore.prototype.zonesAt,
};
function useReaders(mode: string): void {
  if (mode === 'new') {
    Object.assign(BuildingStore.prototype, { byType: KEPT.byType });
    Object.assign(RoomStore.prototype, { roomZones: KEPT.roomZones, hearthHallTiles: KEPT.hearthHallTiles, hearthHallTier: KEPT.hearthHallTier });
    Object.assign(ZoneStore.prototype, { zonesAt: KEPT.zonesAt });
    return;
  }
  Object.assign(BuildingStore.prototype, {
    byType(this: BuildingStore, type: string): EntityId[] { return this.all().filter((id) => this.typeIdOf(id) === type); },
  });
  Object.assign(RoomStore.prototype, {
    roomZones(this: RoomStore): EntityId[] {
      return this.host.entities.with(C.Room).map((id) => (this.host.entities.get(id, C.Room) as Room).zoneId).sort((a, b) => a - b);
    },
    hearthHallTiles(this: RoomStore): TileIndex[] {
      for (const zoneId of this.roomZones()) {
        if (this.host.zones.typeIdOf(zoneId) !== 'hearth_hall') continue;
        if (this.room(zoneId)?.requirementsMet === true) return (this.host.zones.zone(zoneId) as Zone).tiles.slice();
      }
      const hearth = this.host.buildings.hearthId;
      const b = hearth === 0 ? undefined : this.host.buildings.get(hearth);
      if (b === undefined || b.state !== 'built') return [];
      const out: TileIndex[] = [];
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
        const t = this.host.map.offset(b.origin, dx, dy, 0);
        if (t >= 0) out.push(t);
      }
      return out.sort((a, c) => a - c);
    },
    hearthHallTier(this: RoomStore): number {
      for (const zoneId of this.roomZones()) {
        if (this.host.zones.typeIdOf(zoneId) !== 'hearth_hall') continue;
        const room = this.room(zoneId);
        if (room?.requirementsMet === true) return room.tier;
      }
      const tiles = this.hearthHallTiles();
      return tiles.length === 0 ? 0 : this.score(tiles, 'hearth_hall').tier;
    },
  });
  Object.assign(ZoneStore.prototype, {
    zonesAt(this: ZoneStore, i: TileIndex): EntityId[] {
      const out: EntityId[] = [];
      const main = this.zoneAt.get(i);
      if (main !== undefined) out.push(main);
      for (const id of this.all()) {
        if (id === main || this.typeIdOf(id) !== 'meeting_area') continue;
        if ((this.zone(id) as Zone).tiles.includes(i)) out.push(id);
      }
      return out.sort((a, b) => a - b);
    },
  });
}

/** Each result printed and appended to out/perf-alloc/results.jsonl (Vitest may hold back a passing test's output). */
let cpuNoted = false;
function emit(line: string): void {
  console.log(line);
  mkdirSync(OUT, { recursive: true });
  if (!cpuNoted) { cpuNoted = true; appendFileSync(`${OUT}/results.${CASE.replace(/,/g, '-')}.txt`, `cpu: ${cpus()[0]?.model ?? '?'} x${cpus().length}\n`); }
  appendFileSync(`${OUT}/results.${CASE.replace(/,/g, '-')}.txt`, `${line}\n`);
}

interface Meter {
  tick: Map<string, number>;
  on: Map<string, number>;
  pathing: number;
  ticks: number;
  wall: number;
  worst: number;
}
const freshMeter = (): Meter => ({ tick: new Map(), on: new Map(), pathing: 0, ticks: 0, wall: 0, worst: 0 });

/** Wraps every system's tick and handle and the connectivity pass, adding into `meter()`. */
function instrument(game: HeadlessGame, meter: () => Meter): void {
  const now = (): number => performance.now();
  for (const system of game.world.scheduler.inOrder()) {
    const tick = system.tick.bind(system);
    const handle = system.handle.bind(system);
    const id = system.id;
    system.tick = (ctx: TickContext): void => { const t = now(); tick(ctx); const m = meter(); m.tick.set(id, (m.tick.get(id) ?? 0) + now() - t); };
    system.handle = (event: GameEvent, ctx: TickContext): void => {
      const t = now(); handle(event, ctx); const m = meter(); m.on.set(id, (m.on.get(id) ?? 0) + now() - t);
    };
  }
  const pass = game.world.connectivityPass;
  game.world.connectivityPass = (): void => { const t = now(); pass?.(); meter().pathing += now() - t; };
}

function census(game: HeadlessGame): Record<string, number> {
  const e = game.world.entities;
  const factions: Record<string, number> = {};
  for (const id of e.with(C.Creature)) {
    const f = String(e.get(id, C.Creature)?.faction ?? '?');
    factions[f] = (factions[f] ?? 0) + 1;
  }
  return { dwarves: e.with(C.Labors).length, items: e.with(C.Item).length, buildings: e.with(C.Building).length,
    tame: e.with(C.Tame).length, wild: e.with(C.Wild).length, ...Object.fromEntries(Object.entries(factions).map(([k, v]) => [`f_${k}`, v])) };
}

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
function summary(m: Meter): Record<string, unknown> {
  const per = (map: Map<string, number>): Record<string, number> =>
    Object.fromEntries([...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, r3(v / m.ticks)]));
  const systems = [...m.tick.values()].reduce((a, b) => a + b, 0);
  return { ticks: m.ticks, avg: r3(m.wall / m.ticks), worst: r3(m.worst), pathing: r3(m.pathing / m.ticks),
    core: r3((m.wall - systems - m.pathing) / m.ticks), tick: per(m.tick), on: per(m.on) };
}

function timedSteps(game: HeadlessGame, m: Meter, n: number, step: (k: number) => void = () => game.step(1)): void {
  for (let k = 0; k < n; k += 1) {
    const t = performance.now();
    step(k);
    const ms = performance.now() - t;
    m.wall += ms;
    m.worst = Math.max(m.worst, ms);
    m.ticks += 1;
  }
}

describe.runIf(CASE.split(',').includes('fixtures'))('perf-alloc: the saved fixtures', () => {
  it('times every system on each fixture', async () => {
    const names = (process.env['PROBE_FIXTURES'] ?? 'played,furniture,scripted,siege').split(',');
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const name of names) {
        const modes = process.env['PROBE_AB'] === '1' ? (pass % 2 === 0 ? ['old', 'new'] : ['new', 'old']) : ['new'];
        for (const mode of modes) {
          useReaders(mode);
          const path = FIXTURE_PATHS[name] ?? name;
          const game = (await loadGame(readFileSync(path), { now: () => performance.now() })).game;
          game.step(200);
          const m = freshMeter();
          instrument(game, () => m);
          timedSteps(game, m, TICKS);
          emit(`perf_alloc: ${JSON.stringify({ kind: 'fixture', name, mode, pass, tickAt: game.world.calendar.tick, hash: game.hash(), census: census(game), ...summary(m) })}`);
        }
      }
    }
    expect(names.length).toBeGreaterThan(0);
  }, 4 * 60 * 60 * 1000);
});

describe.runIf(CASE.split(',').includes('years'))('perf-alloc: the three-year seeds by window', () => {
  it('plays each seed and times its systems by window', async () => {
    mkdirSync(OUT, { recursive: true });
    const seeds = (process.env['PROBE_SEEDS'] ?? 'three-years-p0-1,three-years-p2-3,three-years-p4-1').split(',');
    const end = Number(process.env['PROBE_END'] ?? 336) * TICKS_PER_DAY;
    const window = Number(process.env['PROBE_WINDOW_DAYS'] ?? 28) * TICKS_PER_DAY;
    const saveDays = (process.env['PROBE_SAVE_DAYS'] ?? '224,300,336').split(',').map(Number);
    for (const seed of seeds) {
      const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '0');
      const w = threeYearsWorld(seed, peril);
      const state = setupThreeYearsFortress(w);
      let m = freshMeter();
      instrument(w.game, () => m);
      const pending: Promise<void>[] = [];
      const save = (name: string): void => {
        pending.push(saveGame(w.game, { kind: 'manual' }).then((bytes) => writeFileSync(`${OUT}/${seed}-${name}.deepholm`, bytes)));
      };
      const arrivals: { tick: number; name: string }[] = [];
      const raids: string[] = [];
      w.game.world.onEvents((batch) => {
        for (const e of batch) {
          if (e.type !== 'RaidArrived') continue;
          const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
          raids.push(`d${day}:${String(e['kind'])}x${String(e['size'])}`);
          if (day >= 225) arrivals.push({ tick: w.tick + 300, name: `${String(e['kind'])}-d${day}` });
        }
      });
      const days = [...saveDays].sort((a, b) => a - b);
      const bootstrap = 20 * TICKS_PER_DAY;
      let windowStart = w.tick;
      while (w.tick < end) {
        const chunk = Math.min(w.tick < bootstrap ? 100 : 300, end - w.tick, windowStart + window - w.tick);
        const t = performance.now();
        const before = w.tick;
        playThreeYears(w, state, chunk);
        m.wall += performance.now() - t;
        m.ticks += w.tick - before;
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
        while (arrivals.length > 0 && w.tick >= arrivals[0]!.tick) save(arrivals.shift()!.name);
        while (days.length > 0 && w.tick >= (days[0]! - 1) * TICKS_PER_DAY) save(`day${days.shift()!}`);
        if (w.tick - windowStart >= window || w.tick >= end) {
          emit(`perf_alloc: ${JSON.stringify({ kind: 'window', seed, fromDay: Math.floor(windowStart / TICKS_PER_DAY) + 1,
            toDay: Math.floor(w.tick / TICKS_PER_DAY), census: census(w.game), raids: raids.splice(0), ...summary(m) })}`);
          m = freshMeter();
          windowStart = w.tick;
        }
      }
      save(`day${Math.floor(end / TICKS_PER_DAY)}-end`);
      await Promise.all(pending);
    }
    expect(seeds.length).toBeGreaterThan(0);
  }, 5 * 60 * 60 * 1000);
});

interface ProfileNode {
  readonly id: number;
  readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
  readonly children?: readonly number[];
}
interface Profile { readonly nodes: readonly ProfileNode[]; readonly samples: readonly number[]; readonly timeDeltas: readonly number[] }

describe.runIf(CASE.split(',').includes('profile'))('perf-alloc: a save profiled by system', () => {
  it('names the functions each system spends its time in', async () => {
    const path = FIXTURE_PATHS[process.env['PROBE_SAVE'] ?? 'played'] ?? (process.env['PROBE_SAVE'] as string);
    const topN = Number(process.env['PROBE_TOP'] ?? 25);
    const game = (await loadGame(readFileSync(path), { now: () => performance.now() })).game;
    game.step(200);
    const m = freshMeter();
    instrument(game, () => m);
    timedSteps(game, m, TICKS);
    emit(`perf_alloc: ${JSON.stringify({ kind: 'profile-timing', path, census: census(game), ...summary(m) })}`);
    // The same ticks again on a fresh load, profiled (the timed pass's costs come in bursts on some ticks).
    const again = (await loadGame(readFileSync(path), { now: () => performance.now() })).game;
    again.step(200);
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.setSamplingInterval', { interval: 100 });
    await session.post('Profiler.start');
    again.step(TICKS);
    const { profile } = (await session.post('Profiler.stop')) as { profile: Profile };
    session.disconnect();
    if (process.env['PROBE_PROFILE_OUT']) writeFileSync(process.env['PROBE_PROFILE_OUT'], JSON.stringify(profile));
    const byId = new Map(profile.nodes.map((n) => [n.id, n] as const));
    const parent = new Map<number, number>();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const name = (f: ProfileNode['callFrame']): string =>
      `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*\/src\//, '').split('?')[0]}:${f.lineNumber + 1}`;
    // By system folder: the outermost frame of the stack under src/systems/<folder>/ (or core/pathing) names the owner.
    const owners = new Map<string, { ms: number; total: Map<string, number>; self: Map<string, number> }>();
    let all = 0;
    profile.samples.forEach((leaf, k) => {
      const ms = (profile.timeDeltas[k] ?? 0) / 1000;
      all += ms;
      const stack: ProfileNode[] = [];
      for (let at: number | undefined = leaf; at !== undefined; at = parent.get(at)) { const n = byId.get(at); if (n) stack.push(n); }
      let owner = 'other';
      let ownerAt = stack.length;
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const hit = /\/src\/systems\/([a-z]+)\//.exec(stack[i]!.callFrame.url);
        if (hit) { owner = hit[1]!; ownerAt = i; break; }
      }
      if (owner === 'other') {
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          const hit = /\/src\/(core|pathing|app)\/([a-z-]+)/.exec(stack[i]!.callFrame.url);
          if (hit) { owner = `${hit[1]}/${hit[2]}`; ownerAt = i; break; }
        }
      }
      const o = owners.get(owner) ?? { ms: 0, total: new Map(), self: new Map() };
      owners.set(owner, o);
      o.ms += ms;
      const leafName = name(stack[0]!.callFrame);
      o.self.set(leafName, (o.self.get(leafName) ?? 0) + ms);
      const seen = new Set<string>();
      for (let i = 0; i <= Math.min(ownerAt, stack.length - 1); i += 1) {
        const nm = name(stack[i]!.callFrame);
        if (seen.has(nm)) continue;
        seen.add(nm);
        o.total.set(nm, (o.total.get(nm) ?? 0) + ms);
      }
    });
    const lines = [`profile of ${path}: ${TICKS} ticks, ${(all / TICKS).toFixed(3)} ms/tick sampled`];
    for (const [owner, o] of [...owners.entries()].sort((a, b) => b[1].ms - a[1].ms)) {
      if (o.ms / TICKS < 0.005) continue;
      lines.push(`== ${owner}: ${(o.ms / TICKS).toFixed(3)} ms/tick`);
      for (const [nm, ms] of [...o.total.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)) {
        lines.push(`   total ${(ms / TICKS).toFixed(3).padStart(7)}  self ${((o.self.get(nm) ?? 0) / TICKS).toFixed(3).padStart(7)}  ${nm}`);
      }
    }
    emit(lines.join('\n'));
    expect(all).toBeGreaterThan(0);
  }, 2 * 60 * 60 * 1000);
});
