/**
 * NOT FOR MASTER: T-1595's probe. The same file runs in the old build's tree and in the new one's.
 *   TC_MODE=gen      each of TC_SEEDS played as the sweep plays it to day TC_END, its systems timed by 14-day windows;
 *                    with TC_SAVE=1 saves every 14 days of years 1 and 3 and 300 ticks after each arrival of year 3, to TC_SAVES.
 *   TC_MODE=replay   every save named in TC_LIST loaded, 200 ticks, then TC_TICKS timed by system.
 *                    TC_DROP=<file of species ids>: the wild animals of every species not in it are taken off first.
 *   TC_MODE=profile  as replay, under V8's sampling profiler: the functions' self and total time, summed by class of save.
 *   TC_MODE=species  writes the creature ids of this build to TC_OUT.
 * Results are appended to TC_OUT, one JSON a line, each with TC_SIDE.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { cpus } from 'node:os';
import { basename } from 'node:path';
import { expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const env = process.env;
const MODE = env['TC_MODE'] ?? '';
const OUT = env['TC_OUT'] ?? 'out/tick-cost.jsonl';
const TICKS = Number(env['TC_TICKS'] ?? 2_000);
const write = (row: object): void => appendFileSync(OUT, JSON.stringify({ side: env['TC_SIDE'], pass: Number(env['TC_PASS'] ?? 0), ...row }) + '\n');

interface Meter { tick: Map<string, number>; on: Map<string, number>; pathing: number; ticks: number; wall: number; worst: number; seen: Record<string, number>[] }
const fresh = (): Meter => ({ tick: new Map(), on: new Map(), pathing: 0, ticks: 0, wall: 0, worst: 0, seen: [] });
const add = (m: Map<string, number>, k: string, v: number): void => void m.set(k, (m.get(k) ?? 0) + v);

function instrument(game: HeadlessGame, meter: () => Meter): void {
  for (const system of game.world.scheduler.inOrder()) {
    const tick = system.tick.bind(system);
    const handle = system.handle.bind(system);
    const id = system.id;
    system.tick = (ctx: TickContext): void => { const t = performance.now(); tick(ctx); add(meter().tick, id, performance.now() - t); };
    system.handle = (event: GameEvent, ctx: TickContext): void => { const t = performance.now(); handle(event, ctx); add(meter().on, id, performance.now() - t); };
  }
  const pass = game.world.connectivityPass;
  game.world.connectivityPass = (): void => { const t = performance.now(); pass?.(); meter().pathing += performance.now() - t; };
}

const speciesId = (game: HeadlessGame, s: number): string => game.registry.table<{ id: string }>('creatures').byIndex(s)?.id ?? '?';
function census(game: HeadlessGame): Record<string, number> {
  const e = game.world.entities;
  const hostile = e.with(C.Hostile).length;
  const raiders = e.with(C.Hostile).filter((id) => (e.get(id, C.Hostile)?.partyId ?? 0) !== 0).length;
  return { dwarves: e.with(C.Labors).length, wild: e.with(C.Wild).length, tame: e.with(C.Tame).length, hostile, raiders, creatures: e.with(C.Creature).length,
    items: e.with(C.Item).length, buildings: e.with(C.Building).length };
}
function wildKinds(game: HeadlessGame): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of game.world.entities.with(C.Wild)) { const k = speciesId(game, game.world.entities.get(id, C.Creature)?.species ?? 0); out[k] = (out[k] ?? 0) + 1; }
  return out;
}
const r4 = (x: number): number => Math.round(x * 10000) / 10000;
function summary(m: Meter): Record<string, unknown> {
  const per = (x: Map<string, number>): Record<string, number> => Object.fromEntries([...x].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, r4(v / m.ticks)]));
  const inside = [...m.tick.values(), ...m.on.values()].reduce((a, b) => a + b, 0) + m.pathing;
  const mean: Record<string, number> = {};
  for (const s of m.seen) for (const [k, v] of Object.entries(s)) mean[k] = (mean[k] ?? 0) + v / m.seen.length;
  for (const k of Object.keys(mean)) mean[k] = r4(mean[k]!);
  return { ticks: m.ticks, avg: r4(m.wall / m.ticks), worst: r4(m.worst), pathing: r4(m.pathing / m.ticks), core: r4((m.wall - inside) / m.ticks), tick: per(m.tick), on: per(m.on), mean };
}
function timed(game: HeadlessGame, m: Meter, n: number): void {
  for (let k = 0; k < n; k += 1) {
    if (k % 100 === 0) m.seen.push(census(game));
    const t = performance.now();
    game.step(1);
    const ms = performance.now() - t;
    m.wall += ms; m.worst = Math.max(m.worst, ms); m.ticks += 1;
  }
}
const load = async (path: string): Promise<HeadlessGame> => (await loadGame(readFileSync(path), { now: () => performance.now() })).game;

/** Takes off the wild animals whose species are not in the list; how many went. */
function drop(game: HeadlessGame, keep: ReadonlySet<string>): number {
  const animals = game.world.scheduler.byId('08') as unknown as { despawn(ctx: unknown, id: number): void };
  const { world } = game;
  const ids = world.entities.with(C.Wild).filter((id) => !keep.has(speciesId(game, world.entities.get(id, C.Creature)?.species ?? 0)));
  for (const id of ids) animals.despawn({ world, tick: world.calendar.tick, emit: () => undefined }, id);
  return ids.length;
}

it.runIf(MODE === 'species')('species', () => {
  const table = contentRegistry().table<{ id: string }>('creatures');
  const ids: string[] = [];
  for (let s = 1; s <= table.size; s += 1) ids.push(table.byIndex(s)?.id ?? '?');
  writeFileSync(OUT, ids.join('\n'));
});

it.runIf(MODE === 'gen')('gen', async () => {
  write({ kind: 'cpu', cpu: cpus()[0]?.model, n: cpus().length });
  const dir = env['TC_SAVES'] ?? 'out/saves';
  mkdirSync(dir, { recursive: true });
  for (const seed of (env['TC_SEEDS'] ?? '').split(',')) {
    const w = threeYearsWorld(seed, Number(/-p(\d)-/.exec(seed)?.[1] ?? '0'));
    const state = setupThreeYearsFortress(w);
    let m = fresh();
    instrument(w.game, () => m);
    const save = async (name: string): Promise<void> => {
      writeFileSync(`${dir}/${seed}-${name}.deepholm`, await saveGame(w.game, { kind: 'manual' }));
      write({ kind: 'save', save: `${seed}-${name}`, ...census(w.game), kinds: wildKinds(w.game) });
    };
    const arrivals: { tick: number; name: string }[] = [];
    w.game.world.onEvents((batch) => {
      for (const e of batch) if (e.type === 'RaidArrived') {
        const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
        if (day > 112) arrivals.push({ tick: w.tick + 300, name: `raid-d${day}-${String(e['kind'])}x${String(e['size'])}` });
      }
    });
    const end = Number(env['TC_END'] ?? 336) * TICKS_PER_DAY;
    const window = 14 * TICKS_PER_DAY;
    let from = w.tick;
    while (w.tick < end) {
      const chunk = Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, end - w.tick, from + window - w.tick);
      m.seen.push(census(w.game));
      const before = w.tick;
      const t = performance.now();
      playThreeYears(w, state, chunk);
      m.wall += performance.now() - t;
      m.ticks += w.tick - before;
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      if (env['TC_SAVE'] === '1') while (arrivals.length > 0 && w.tick >= arrivals[0]!.tick) await save(arrivals.shift()!.name);
      if (w.tick - from >= window || w.tick >= end) {
        const day = Math.round(w.tick / TICKS_PER_DAY);
        write({ kind: 'window', seed, day, kinds: wildKinds(w.game), ...summary(m) });
        if (env['TC_SAVE'] === '1' && ((day >= 28 && day <= 112) || day >= 238)) await save(`d${String(day).padStart(3, '0')}`);
        m = fresh();
        from = w.tick;
      }
    }
  }
}, 5 * 3_600_000);

const LIST = (): string[] => readFileSync(env['TC_LIST'] ?? '', 'utf8').split('\n').filter((l) => l !== '');
const KEEP = (): ReadonlySet<string> | null => (env['TC_DROP'] ? new Set(readFileSync(env['TC_DROP'], 'utf8').split('\n')) : null);

it.runIf(MODE === 'replay')('replay', async () => {
  write({ kind: 'cpu', cpu: cpus()[0]?.model, n: cpus().length });
  const list = LIST();
  // The compiler's warm-up: the first save once, not counted.
  { const g = await load(list[0]!); g.step(1_500); }
  for (const path of list) {
    const game = await load(path);
    const keep = KEEP();
    const gone = keep === null ? 0 : drop(game, keep);
    game.step(200);
    const m = fresh();
    instrument(game, () => m);
    const kinds = wildKinds(game);
    timed(game, m, TICKS);
    write({ kind: 'replay', save: basename(path, '.deepholm'), gone, kinds, hash: game.hash(), ...summary(m) });
  }
  expect(list.length).toBeGreaterThan(0);
}, 5 * 3_600_000);

interface Node { readonly id: number; readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number }; readonly children?: readonly number[] }
it.runIf(MODE === 'profile')('profile', async () => {
  const list = LIST();
  { const g = await load(list[0]!); g.step(1_500); }
  const sums = new Map<string, { ticks: number; all: number; self: Map<string, number>; total: Map<string, number> }>();
  for (const path of list) {
    const game = await load(path);
    game.step(200);
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.setSamplingInterval', { interval: 200 });
    await session.post('Profiler.start');
    game.step(TICKS);
    const { profile } = (await session.post('Profiler.stop')) as unknown as { profile: { nodes: Node[]; samples: number[]; timeDeltas: number[] } };
    session.disconnect();
    const byId = new Map(profile.nodes.map((n) => [n.id, n] as const));
    const parent = new Map<number, number>();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const name = (n: Node): string => `${n.callFrame.functionName || `(anon:${n.callFrame.lineNumber + 1})`} ${n.callFrame.url.replace(/^.*\/src\//, '').split('?')[0]}`;
    const cls = /raid|siege/.test(path) ? 'raid' : /-d(\d+)\./.test(path) && Number(/-d(\d+)\./.exec(path)![1]) <= 112 ? 'small' : 'large';
    const s = sums.get(cls) ?? { ticks: 0, all: 0, self: new Map(), total: new Map() };
    sums.set(cls, s);
    s.ticks += TICKS;
    profile.samples.forEach((leaf, k) => {
      const ms = (profile.timeDeltas[k] ?? 0) / 1000;
      s.all += ms;
      add(s.self, name(byId.get(leaf)!), ms);
      const seen = new Set<string>();
      for (let at: number | undefined = leaf; at !== undefined; at = parent.get(at)) { const nm = name(byId.get(at)!); if (!seen.has(nm)) { seen.add(nm); add(s.total, nm, ms); } }
    });
  }
  for (const [cls, s] of sums) {
    const top = (m: Map<string, number>): Record<string, number> => Object.fromEntries([...m].filter(([, v]) => v / s.ticks > 0.001).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, r4(v / s.ticks)]));
    write({ kind: 'profile', cls, ticks: s.ticks, all: r4(s.all / s.ticks), self: top(s.self), total: top(s.total) });
  }
}, 5 * 3_600_000);
