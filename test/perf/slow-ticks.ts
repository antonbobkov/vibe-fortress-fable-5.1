/**
 * The slow ticks of a save: which they are, what they spend their time in, and whether they are slow again.
 *
 * A script, not a test, bundled as the game is (vitest's module wrapper makes every imported call dearer):
 *
 *   npx esbuild test/perf/slow-ticks.ts --bundle --platform=node --format=esm --outfile=out/scratch/slow.mjs
 *   node out/scratch/slow.mjs time a.deepholm 3000 3       # 3 passes of 3,000 ticks: each tick over SLOW_MS (25) by its quickest pass
 *   node out/scratch/slow.mjs profile a.deepholm 120,1500  # those ticks after the load, by function (PASSES times, default 3)
 *   node out/scratch/slow.mjs hash a.deepholm 1000 out.txt [reloadAt]  # the world hash of every tick, saved and loaded at `reloadAt`
 *   node out/scratch/slow.mjs load a.deepholm 10           # loading, saving, and the first ticks after a load
 *   node out/scratch/slow.mjs year a.deepholm 134400 2     # a whole year: the worst single ticks and the kinds of hitch, by the clock and by what happened
 *
 * `time` writes `SLOW_JSON` too, if given: every tick's quickest time, to put two versions of the code side by side.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { PerformanceObserver } from 'node:perf_hooks';
import { basename } from 'node:path';
import { gameHeader, gameSections, loadGame, saveGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { worldHash, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';

const SLOW_MS = Number(process.env['SLOW_MS'] ?? 25);
const now = (): number => performance.now();
const open = async (path: string): Promise<HeadlessGame> => (await loadGame(readFileSync(path), { now })).game;
const breathe = (): Promise<void> => new Promise((done) => { setImmediate(done); });
const reopened = async (game: HeadlessGame): Promise<HeadlessGame> =>
  (await loadGame(await saveGame(game, { kind: 'manual', ...(game.worldMap === null ? {} : { worldMap: game.worldMap }) } as never))).game;

type Parts = Map<string, number>;

/** Every system's tick, and its handler of each event, adds its time to `parts()`. */
function instrument(game: HeadlessGame, parts: () => Parts): void {
  const add = (key: string, ms: number): void => { const p = parts(); p.set(key, (p.get(key) ?? 0) + ms); };
  for (const system of game.world.scheduler.inOrder()) {
    const tick = system.tick.bind(system);
    const handle = system.handle.bind(system);
    system.tick = (ctx: TickContext): void => { const t = now(); tick(ctx); add(system.id, now() - t); };
    system.handle = (event: GameEvent, ctx: TickContext): void => { const t = now(); handle(event, ctx); add(`${system.id}<${event.type}`, now() - t); };
  }
  const pass = game.world.connectivityPass;
  game.world.connectivityPass = (): void => { const t = now(); pass?.(); add('connectivity', now() - t); };
}

const biggest = (parts: Parts, least: number): string => [...parts].filter(([, ms]) => ms >= least).sort((a, b) => b[1] - a[1]).map(([k, ms]) => `${k} ${ms.toFixed(1)}`).join(', ');

async function time(path: string, ticks: number, passes: number): Promise<void> {
  const best = new Float64Array(ticks).fill(Infinity);
  const worst = new Float64Array(ticks);
  const kept: Parts[] = [];
  const collected = new Float64Array(ticks);
  const world: number[] = [];
  let about = '';
  for (let pass = 0; pass < passes; pass += 1) {
    const game = await open(path);
    if (pass === 0) about = `${game.world.entities.with(C.Labors).length} dwarves, ${game.world.entities.with(C.Hostile).length} hostiles, ${game.world.entities.count} entities`;
    let current: Parts = new Map();
    instrument(game, () => current);
    const starts = new Float64Array(ticks);
    const gc: { at: number; ms: number }[] = [];
    const watch = new PerformanceObserver((list) => { for (const e of list.getEntries()) gc.push({ at: e.startTime, ms: e.duration }); });
    watch.observe({ entryTypes: ['gc'] });
    for (let k = 0; k < ticks; k += 1) {
      current = new Map();
      world[k] = game.world.calendar.tick;
      const t = now();
      starts[k] = t;
      game.step(1);
      const ms = now() - t;
      if (ms < (best[k] as number)) { best[k] = ms; kept[k] = current; }
      worst[k] = Math.max(worst[k] as number, ms);
      if (k % 50 === 49) await breathe();
    }
    await breathe();
    watch.disconnect();
    let k = 0;
    for (const { at, ms } of gc) {
      while (k + 1 < ticks && (starts[k + 1] as number) <= at) k += 1;
      collected[k] = (collected[k] as number) + ms / passes;
    }
  }
  const sorted = [...best].sort((a, b) => a - b);
  const at = (q: number): string => (sorted[Math.min(ticks - 1, Math.floor(ticks * q))] as number).toFixed(1);
  const over = (ms: number): number => sorted.filter((v) => v > ms).length;
  const mean = [...best].reduce((a, b) => a + b, 0) / ticks;
  console.log(`${basename(path)}: ${about}; ${ticks} ticks, quickest of ${passes}: average ${mean.toFixed(2)}, median ${at(0.5)}, 99th ${at(0.99)}, longest ${at(1)} ms; over 25 ms ${over(25)}, over 16 ms ${over(16)}, over 50 ms ${over(50)}; in one pass or more over 25 ms ${[...worst].filter((v) => v > 25).length}`);
  for (let k = 0; k < ticks; k += 1) {
    if ((best[k] as number) <= SLOW_MS) continue;
    const t = world[k] as number;
    const when = t % TICKS_PER_DAY === 0 ? ' new day' : t % TICKS_PER_HOUR === 0 ? ' new hour' : '';
    console.log(`  +${k} (${t}${when}) ${(best[k] as number).toFixed(1)} to ${(worst[k] as number).toFixed(1)} ms, collecting ${(collected[k] as number).toFixed(1)}: ${biggest(kept[k] as Parts, 1)}`);
  }
  const json = process.env['SLOW_JSON'];
  if (json !== undefined) appendFileSync(json, `${JSON.stringify({ save: basename(path), best: [...best].map((v) => Math.round(v * 100) / 100) })}\n`);
}

interface Node { readonly id: number; readonly callFrame: { readonly functionName: string; readonly lineNumber: number }; readonly children?: readonly number[] }

async function profile(path: string, wanted: ReadonlySet<number>, passes: number): Promise<void> {
  const self = new Map<string, number>();
  const total = new Map<string, number>();
  const session = new Session();
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 100 });
  const last = Math.max(...wanted);
  let sum = 0;
  for (let pass = 0; pass < passes; pass += 1) {
    const game = await open(path);
    for (let k = 0; k <= last; k += 1) {
      if (!wanted.has(k)) { game.step(1); continue; }
      await session.post('Profiler.start');
      const t = now();
      game.step(1);
      sum += now() - t;
      const got = (await session.post('Profiler.stop')).profile as unknown as { nodes: Node[]; samples: number[]; timeDeltas: number[] };
      const byId = new Map(got.nodes.map((n) => [n.id, n] as const));
      const parent = new Map<number, number>();
      for (const n of got.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
      got.samples.forEach((id, i) => {
        const ms = (got.timeDeltas[i] ?? 0) / 1000;
        const seen = new Set<string>();
        for (let node: number | undefined = id; node !== undefined; node = parent.get(node)) {
          const f = (byId.get(node) as Node).callFrame;
          const name = `${f.functionName || '(anonymous)'}:${f.lineNumber + 1}`;
          if (node === id) self.set(name, (self.get(name) ?? 0) + ms);
          if (!seen.has(name)) total.set(name, (total.get(name) ?? 0) + ms);
          seen.add(name);
        }
      });
    }
  }
  const runs = passes * wanted.size;
  console.log(`${basename(path)}: ticks ${[...wanted].join(', ')}, ${passes} passes, ${(sum / runs).toFixed(1)} ms each`);
  for (const [label, m, n] of [['self', self, 15], ['total', total, 45]] as const) {
    console.log(` ${label}:`);
    for (const [name, ms] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`  ${(ms / runs).toFixed(2).padStart(7)}  ${name}`);
  }
}

async function hash(path: string, ticks: number, out: string, reloadAt: number): Promise<void> {
  let game = await open(path);
  const lines: string[] = [];
  for (let k = 0; k < ticks; k += 1) {
    if (k === reloadAt) game = await reopened(game);
    game.step(1);
    lines.push(`${game.world.calendar.tick} ${worldHash(game)}`);
  }
  writeFileSync(out, `${lines.join('\n')}\n`);
  console.log(`${basename(path)}: ${ticks} hashes, the last ${lines.at(-1)}`);
}

async function load(path: string, passes: number): Promise<void> {
  const rows: number[][] = [];
  let bytes = 0;
  for (let pass = 0; pass < passes; pass += 1) {
    const file = readFileSync(path);
    let t = now();
    const { game } = await loadGame(file, { now });
    const row = [now() - t];
    for (let k = 0; k < 20; k += 1) { t = now(); game.step(1); row.push(now() - t); }
    t = now();
    bytes = (await saveGame(game, { kind: 'manual', ...(game.worldMap === null ? {} : { worldMap: game.worldMap }) } as never)).byteLength;
    row.push(now() - t);
    rows.push(row);
  }
  const mid = (i: number): number => rows.map((r) => r[i] as number).sort((a, b) => a - b)[Math.floor(passes / 2)] as number;
  const second = Array.from({ length: 20 }, (_, k) => mid(k + 1));
  console.log(`${basename(path)}: load first ${(rows[0]?.[0] as number).toFixed(0)}, middle ${mid(0).toFixed(0)} ms; save ${mid(21).toFixed(0)} ms, ${bytes} bytes; the first 20 ticks ${second.reduce((a, b) => a + b, 0).toFixed(0)} ms (the very first ${second[0]?.toFixed(1)}; of a fresh page ${rows[0]?.slice(1, 21).reduce((a, b) => a + b, 0).toFixed(0)}): ${second.map((v) => v.toFixed(1)).join(' ')}`);
}

/** The kinds of tick by the clock: the first of a season, a day or an hour, the one after it (what runs every 10 ticks at phase 1), and the rest. */
const clockKind = (tick: number): string => tick % (TICKS_PER_DAY * DAYS_PER_SEASON) === 0 ? 'season' : tick % TICKS_PER_DAY === 0 ? 'day'
  : tick % TICKS_PER_HOUR === 0 ? 'hour' : tick % TICKS_PER_HOUR === 1 ? 'after the hour' : 'other';

/**
 * A long stretch played once a pass, each tick by its quickest pass. Told: each kind of tick by the clock, the kinds of
 * tick by the part that is longest in it, the worst single ticks with their parts and their rarer events, and what the
 * app's saves at a new season hold the game for.
 */
async function year(path: string, ticks: number, passes: number): Promise<void> {
  const best = new Float64Array(ticks).fill(Infinity);
  const kept: (Parts | undefined)[] = new Array<Parts | undefined>(ticks);
  const events: (string[] | undefined)[] = new Array<string[] | undefined>(ticks);
  const world = new Float64Array(ticks);
  const seen = new Map<string, number>();
  const saves: string[] = [];
  let hashed = '';
  for (let pass = 0; pass < passes; pass += 1) {
    const game = await open(path);
    let current: Parts = new Map();
    let batch: string[] = [];
    game.world.onEvents((evs) => { batch = evs.map((e) => e.type); });
    instrument(game, () => current);
    for (let k = 0; k < ticks; k += 1) {
      current = new Map();
      batch = [];
      world[k] = game.world.calendar.tick;
      const t = now();
      game.step(1);
      const ms = now() - t;
      if (ms < (best[k] as number)) { best[k] = ms; kept[k] = ms > 10 ? current : undefined; }
      if (pass === 0) {
        const types = [...new Set(batch)];
        for (const type of types) seen.set(type, (seen.get(type) ?? 0) + 1);
        if (ms > 10) events[k] = types;
      }
      if (batch.includes('SeasonChanged')) {
        const t0 = now();
        const sections = gameSections(game);
        const t1 = now();
        const file = await writeSave(gameHeader(game, 'auto'), sections);
        saves.push(`  pass ${pass + 1}, tick ${world[k] as number}: sections ${(t1 - t0).toFixed(0)} ms, zipped in ${(now() - t1).toFixed(0)} ms, ${file.byteLength} bytes`);
      }
      if (k % 50 === 49) await breathe();
    }
    hashed = worldHash(game);
  }
  const row = (label: string, list: number[]): string => {
    list.sort((a, b) => a - b);
    const q = (f: number): string => (list[Math.min(list.length - 1, Math.floor(list.length * f))] as number).toFixed(1).padStart(6);
    return `  ${label.padEnd(40)} ${String(list.length).padStart(7)} ticks: median ${q(0.5)}, 90th ${q(0.9)}, 99th ${q(0.99)}, longest ${q(1)} ms; over 20 ms ${list.filter((v) => v > 20).length}, over 30 ms ${list.filter((v) => v > 30).length}`;
  };
  console.log(`${basename(path)}: ${ticks} ticks, quickest of ${passes}, hash ${hashed}\nby the clock:`);
  const by = new Map<string, number[]>();
  const put = (m: Map<string, number[]>, key: string, ms: number): void => { const l = m.get(key); if (l === undefined) m.set(key, [ms]); else l.push(ms); };
  for (let k = 0; k < ticks; k += 1) put(by, clockKind(world[k] as number), best[k] as number);
  for (const key of ['season', 'day', 'hour', 'after the hour', 'other']) if (by.has(key)) console.log(row(key, by.get(key) as number[]));
  // Every part that ever took 5 ms of a tick: how often, and how long.
  const partMs = new Map<string, number[]>();
  for (const p of kept) if (p !== undefined) for (const [key, ms] of p) if (ms >= 5) put(partMs, key, ms);
  console.log('parts that took 5 ms or more of a tick over 10 ms:');
  for (const [key, list] of [...partMs].sort((a, b) => Math.max(...b[1]) - Math.max(...a[1])).slice(0, 40)) console.log(row(key, list));
  const order = Array.from({ length: ticks }, (_, k) => k).sort((a, b) => (best[b] as number) - (best[a] as number));
  console.log('the worst ticks:');
  for (const k of order.slice(0, Number(process.env['YEAR_WORST'] ?? 120))) {
    const rare = (events[k] ?? []).filter((e) => (seen.get(e) ?? 0) < ticks / 200).slice(0, 8).join(' ');
    console.log(`  +${k} (${world[k] as number} ${clockKind(world[k] as number)}) ${(best[k] as number).toFixed(1)} ms: ${biggest(kept[k] ?? new Map(), 1)}${rare === '' ? '' : ` | ${rare}`}`);
  }
  console.log(`the saves of a new season:\n${saves.join('\n')}`);
  const json = process.env['SLOW_JSON'];
  if (json !== undefined) appendFileSync(json, `${JSON.stringify({ save: basename(path), hash: hashed, best: [...best].map((v) => Math.round(v * 100) / 100) })}\n`);
}

const [mode, path = '', a = '', b = '', c = ''] = process.argv.slice(2);
if (mode === 'time') await time(path, Number(a || 3000), Number(b || 3));
else if (mode === 'profile') await profile(path, new Set(a.split(',').map(Number)), Number(b || 3));
else if (mode === 'hash') await hash(path, Number(a || 1000), b, Number(c || -1));
else if (mode === 'year') await year(path, Number(a || 134400), Number(b || 2));
else if (mode === 'load') await load(path, Number(a || 10));
else console.log('time | profile | hash | load | year: see the head of test/perf/slow-ticks.ts');
