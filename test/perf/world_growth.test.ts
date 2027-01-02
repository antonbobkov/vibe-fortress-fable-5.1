/**
 * What a hall's world gathers over the years (`docs/process/testing-strategy.md` § The long session): the sweep's halls played on
 * for `G_YEARS` (9), and at the end of each year the heap by owner (`heap-owners.mjs`), the save by section and by field, and the
 * same world loaded from its own save and played beside it for a day. Both games are in one heap then, `__old` and `__fresh`, and
 * their ticks are timed by turns: what the old one holds or takes over the fresh one is not the world's but its running's.
 *
 *   G_SEEDS="three-years-p1-1:1 three-years-p3-2:3"   the halls, seed:peril, each in a process of its own, two at once
 *
 * It writes `out/growth-<seed>.jsonl`, a line a year, and `out/owners-<seed>-y<n>.json`.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import { describe, expect, it } from 'vitest';
import { gameSections } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { packSections, readJsonSection, type SaveSection } from '@app/save-manager';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { startShadow } from '../scenarios/save-shadow';

const SEEDS = (process.env['G_SEEDS'] ?? '').split(/[ ,]+/).filter((s) => s !== '');
const ONE = process.env['G_ONE'] ?? '';
const YEARS = Number(process.env['G_YEARS'] ?? 9);
const OUT = process.env['G_OUT'] ?? resolve('out');
const FILE = 'test/perf/world_growth.test.ts';
/** A field of the save is named when it is this long, bytes. */
const FIELD_LEAST = 4000;

const sorted = (ms: readonly number[]): number[] => [...ms].sort((a, b) => a - b);
const at = (ms: readonly number[], p: number): number => Math.round((ms[Math.min(ms.length - 1, Math.floor(ms.length * p))] ?? 0) * 100) / 100;
const times = (ms: readonly number[]): { mean: number; median: number; p99: number; worst: number } => {
  const s = sorted(ms);
  return { mean: Math.round((ms.reduce((t, x) => t + x, 0) / Math.max(1, ms.length)) * 100) / 100, median: at(s, 0.5), p99: at(s, 0.99), worst: at(s, 1) };
};

/** The bytes and the entries of each field of the save's JSON sections, four names deep; the entries of a list are one field. */
function fields(sections: readonly SaveSection[]): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  const visit = (value: unknown, path: string, depth: number): number => {
    if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null).length;
    const list = Array.isArray(value) ? value : Object.entries(value);
    let size = 2;
    for (const [k, one] of (Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value))) {
      const plain = Array.isArray(value) || /^-?\d+$/.test(k);
      size += (Array.isArray(value) ? 1 : k.length + 4) + visit(one, depth >= 5 ? path : `${path}.${plain ? '[]' : k}`, depth + 1);
    }
    const row = (out[path] ??= [0, 0]);
    row[0] += size;
    row[1] += list.length;
    return size;
  };
  for (const s of sections) {
    if (s.kind === 0) visit(readJsonSection(s), s.name, 0);
    else out[s.name] = [s.bytes.byteLength, 1];
  }
  return Object.fromEntries(Object.entries(out).filter(([, [size]]) => size >= FIELD_LEAST));
}

async function play(one: string): Promise<void> {
  const [seed = '', peril = '0'] = one.split(':');
  const w = threeYearsWorld(seed, Number(peril));
  const held = globalThis as unknown as Record<string, unknown>;
  // The tables are both games': their own name, and the shortest way to them.
  held['__tables'] = contentRegistry();
  held['__old'] = w.game;
  const state = setupThreeYearsFortress(w);
  const { entities } = w.game.world;
  const folk = (): number => entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress').length;
  const run = (end: number): void => {
    while (w.tick < end && folk() > 0) {
      playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  };
  for (let y = 1; y <= YEARS && folk() > 0; y += 1) {
    run(y * TICKS_PER_YEAR);
    const sections = gameSections(w.game);
    const packed = await packSections(sections);
    const old: number[] = [];
    const fresh: number[] = [];
    const timed = (game: HeadlessGame, into: number[]): void => {
      const { world } = game;
      const step = world.step;
      world.step = function timedStep(this: typeof world): void {
        const t = performance.now();
        step.call(world);
        into.push(performance.now() - t);
      };
    };
    const plain = w.game.world.step;
    timed(w.game, old);
    let equal = false;
    const shadow = startShadow(w.game, { label: `year ${y}`, ticks: TICKS_PER_DAY, objects: false, onStart: (b) => { held['__fresh'] = b; timed(b, fresh); },
      onDone: (r) => { equal = r.divergedAt === null && r.commandMismatch === null; } });
    run(w.tick + TICKS_PER_DAY);
    shadow.stop();
    w.game.world.step = plain;
    const snapshot = `${OUT}/${seed}-y${y}.heapsnapshot`;
    writeHeapSnapshot(snapshot);
    execFileSync('node', ['--max-old-space-size=6000', 'test/perf/heap-owners.mjs', snapshot, `${OUT}/owners-${seed}-y${y}.json`, '8000'], { stdio: 'inherit' });
    rmSync(snapshot);
    delete held['__fresh'];
    const row = { seed, year: y, tick: w.tick, folk: folk(), equal, old: times(old), fresh: times(fresh), save: packed.bytes.byteLength, raw: sections.reduce((t, s) => t + s.bytes.byteLength, 0), fields: fields(sections) };
    appendFileSync(`${OUT}/growth-${seed}.jsonl`, `${JSON.stringify(row)}\n`);
    console.log(`[growth] ${seed} year ${y}: ${row.folk} dwarves, save ${row.save}, raw ${row.raw}, tick old ${JSON.stringify(row.old)} fresh ${JSON.stringify(row.fresh)}, equal ${String(equal)}`);
  }
}

describe('the world over the years', () => {
  it.skipIf(ONE === '')('plays G_ONE', async () => { mkdirSync(OUT, { recursive: true }); await play(ONE); }, 20_000_000);

  it.skipIf(SEEDS.length === 0 || ONE !== '')('plays the halls of G_SEEDS', async () => {
    mkdirSync(OUT, { recursive: true });
    const queue = [...SEEDS];
    const failed: string[] = [];
    await Promise.all([0, 1].map(async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const name = one;
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/growth-${name.replace(':', '-')}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays G_ONE'], { env: { ...process.env, G_ONE: name, G_OUT: OUT, NODE_OPTIONS: '--max-old-space-size=5000' } });
          child.stdout.pipe(log, { end: false });
          child.stderr.pipe(log, { end: false });
          child.on('close', (c) => { log.end(); done(c); });
        });
        console.log(`[hall] ${name} ${String(code)}`);
        if (code !== 0) failed.push(name);
      }
    }));
    expect(failed, 'halls that failed').toEqual([]);
  }, 20_000_000);

  it.skipIf(SEEDS.length > 0 || ONE !== '')('has halls to play', () => { expect(YEARS).toBeGreaterThan(0); });
});
