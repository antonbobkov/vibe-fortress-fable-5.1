/**
 * The slow ticks of a save: which they are, what they spend their time in, and whether they are slow again.
 *
 * A script, not a test, bundled as the game is (vitest's module wrapper makes every imported call dearer):
 *
 *   npx esbuild test/perf/slow-ticks.ts --bundle --platform=node --format=esm --keep-names --outfile=out/scratch/slow.mjs
 *   node out/scratch/slow.mjs time a.deepholm 3000 3       # 3 passes of 3,000 ticks: each tick over SLOW_MS (25) by its quickest pass
 *   node out/scratch/slow.mjs profile a.deepholm 120,1500  # those ticks after the load, by function (PASSES times, default 3)
 *   node out/scratch/slow.mjs hash a.deepholm 1000 out.txt [reloadAt]  # the world hash of every tick, saved and loaded at `reloadAt`
 *   node out/scratch/slow.mjs load a.deepholm 10           # loading, saving, and the first ticks after a load
 *
 * `time` writes `SLOW_JSON` too, if given: every tick's quickest time, to put two versions of the code side by side.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { PerformanceObserver } from 'node:perf_hooks';
import { basename } from 'node:path';
import { loadGame, saveGame } from '@app/game-save';
import { worldHash, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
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

const [mode, path = '', a = '', b = '', c = ''] = process.argv.slice(2);
if (mode === 'time') await time(path, Number(a || 3000), Number(b || 3));
else if (mode === 'profile') await profile(path, new Set(a.split(',').map(Number)), Number(b || 3));
else if (mode === 'hash') await hash(path, Number(a || 1000), b, Number(c || -1));
else if (mode === 'load') await load(path, Number(a || 10));
else console.log('time | profile | hash | load: see the head of test/perf/slow-ticks.ts');
