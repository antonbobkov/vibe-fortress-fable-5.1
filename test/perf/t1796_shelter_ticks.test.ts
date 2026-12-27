/**
 * T-1796: a hall that shelters under the `hearth` alert, tick by tick.
 *
 * `SHELTER_SAVES=a.deepholm,b.deepholm SHELTER_TICKS=200 npx vitest run -c vitest.perf.config.ts test/perf/t1796_shelter_ticks.test.ts`
 *
 * Without `SHELTER_HASH`, the milliseconds a tick after `SHELTER_SETTLE` ticks, and the functions with the most time
 * (`SHELTER_PROFILE=1`). With `SHELTER_HASH=<folder>`, the world hash of every tick goes to `<folder>/<save>.txt`: two versions of the
 * code play alike when their files are the same. `SHELTER_ALERT=<tick>:<level>,...` gives an alert at a tick after the load (a
 * save whose alert is not given, or its end); `SHELTER_RELOAD=<tick>` saves and loads the game there and plays on from it.
 * `SHELTER_CHECK=1` asks the whole-stock search every question put to 13's `foundWithin` too, with `SHELTER_ASK` (default 0) more a tick by
 * chance (the types and materials of things of the hall, on the tiles round one of them, by items and by units), and says how often the two differ.
 * The lines are written to `SHELTER_OUT` (default `out/shelter.txt`) too.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Session } from 'node:inspector/promises';
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import { worldHash, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import type { JobBoard } from '@systems/jobs';
import type { ItemSource } from '@systems/jobs/producers';

const env = process.env;
const SAVES = (env['SHELTER_SAVES'] ?? '').split(',').filter((s) => s !== '');
const TICKS = Number(env['SHELTER_TICKS'] ?? 200);
const SETTLE = Number(env['SHELTER_SETTLE'] ?? 20);
const RELOAD = Number(env['SHELTER_RELOAD'] ?? -1);
const HASHES = env['SHELTER_HASH'];
const ALERTS = new Map((env['SHELTER_ALERT'] ?? '').split(',').filter((s) => s !== '').map((s) => [Number(s.split(':')[0]), s.split(':')[1] as string] as const));
const OUT = env['SHELTER_OUT'] ?? 'out/shelter.txt';

const say = (line: string): void => { mkdirSync('out', { recursive: true }); appendFileSync(OUT, `${line}\n`); console.log(line); };
const alertOf = (game: HeadlessGame): string => game.world.readers.of<{ alert(): string }>('16').alert();

/** Every answer of `foundWithin` beside the one `findUnits` or `findItems` gives with the same tiles allowed. */
function checked(game: HeadlessGame, seen: { asked: number; found: number; differ: number }): void {
  const items = (game.world.services.jobs as unknown as JobBoard).items as ItemSource;
  const within = items.foundWithin?.bind(items);
  if (within === undefined) return;
  items.foundWithin = (filter, n, units, from, area, allowed): boolean => {
    const got = within(filter, n, units, from, area, allowed);
    const inside = (tile: number): boolean => area.has(tile) && (allowed === undefined || allowed(tile));
    const ids = units && items.findUnits !== undefined ? items.findUnits(filter, n, from, false, inside) : items.findItems(filter, n, from, inside);
    const want = ids.reduce((sum, id) => sum + (units ? (items.countOf?.(id) ?? 1) : 1), 0) >= n;
    seen.asked += 1;
    if (want) seen.found += 1;
    if (got !== want) { seen.differ += 1; if (seen.differ <= 10) say(`  DIFFER at ${game.world.calendar.tick}: ${got}, the whole search ${want}: ${JSON.stringify({ filter, n, units, from })}`); }
    return got;
  };
}

/** `n` questions by chance through the checked source: of a thing of the hall, on the tiles round another, from where a dwarf stands. */
function ask(game: HeadlessGame, n: number, rand: (below: number) => number): void {
  const e = game.world.entities;
  const map = game.map;
  const source = (game.world.services.jobs as unknown as JobBoard).items as ItemSource;
  const things = e.with(C.Item);
  const dwarves = e.with(C.Labors);
  for (let k = 0; k < n; k += 1) {
    const thing = things[rand(things.length)] as number;
    const it = e.get(thing, C.Item);
    const at = source.tileOf(rand(3) === 0 ? things[rand(things.length)] as number : thing);
    const from = game.movement.tileOf(dwarves[rand(dwarves.length)] as number);
    if (it === undefined || at < 0) continue;
    const r = rand(9);
    const area = new Set<number>();
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      const x = map.xOf(at) + dx, y = map.yOf(at) + dy;
      if (map.inBounds(x, y, map.zOf(at))) area.add(map.index(x, y, map.zOf(at)));
    }
    const filter = [{ type: it.type }, { type: it.type, materialId: it.material }, { edible: true }, { type: it.type, excludeIds: [thing] }, { itemId: thing }, { types: [it.type, 1 + rand(40)], minQuality: 1 }][rand(6)] as { type: number };
    source.foundWithin?.(filter, 1 + rand(rand(2) === 0 ? 3 : 40), rand(2) === 0, from, area, rand(4) === 0 ? (tile) => tile % 3 !== 0 : undefined);
  }
}

interface Node { readonly id: number; readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number }; readonly children?: readonly number[] }

function profiled(profile: { nodes: Node[]; samples?: number[]; timeDeltas?: number[] }, ticks: number): void {
  const byId = new Map(profile.nodes.map((n) => [n.id, n] as const));
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const name = (n: Node): string => `${n.callFrame.functionName || '(anonymous)'} ${(n.callFrame.url.split('/').pop() ?? '').split('?')[0]}:${n.callFrame.lineNumber + 1}`;
  const self = new Map<string, number>();
  const total = new Map<string, number>();
  (profile.samples ?? []).forEach((id, k) => {
    const ms = (profile.timeDeltas?.[k] ?? 0) / 1000 / ticks;
    const seen = new Set<string>();
    for (let at: number | undefined = id; at !== undefined; at = parent.get(at)) {
      const n = name(byId.get(at) as Node);
      if (at === id) self.set(n, (self.get(n) ?? 0) + ms);
      if (!seen.has(n)) total.set(n, (total.get(n) ?? 0) + ms);
      seen.add(n);
    }
  });
  for (const [label, m, count] of [['self', self, 25], ['total', total, 70]] as const) {
    say(`${label} time:`);
    for (const [n, ms] of [...m].sort((a, b) => b[1] - a[1]).slice(0, count)) say(`  ${ms.toFixed(2).padStart(8)} ms/tick  ${n}`);
  }
}

describe('T-1796: a sheltering hall, tick by tick', () => {
  it.each(SAVES)('%s', async (path) => {
    let game = (await loadGame(readFileSync(path))).game;
    say(`${basename(path)}: alert ${alertOf(game)}, ${game.world.entities.count} entities`);
    const seen = { asked: 0, found: 0, differ: 0 };
    const check = env['SHELTER_CHECK'] === '1';
    if (check) checked(game, seen);
    let chance = 12345;
    const rand = (below: number): number => { chance = (Math.imul(chance, 1103515245) + 12345) >>> 0; return (chance >>> 8) % below; };
    const hashes: string[] = [];
    const times: number[] = [];
    const session = new Session();
    session.connect();
    const profile = env['SHELTER_PROFILE'] === '1';
    for (let k = 0; k < SETTLE + TICKS; k += 1) {
      const level = ALERTS.get(k);
      if (level !== undefined) say(`  tick +${k}: alert ${level}: ${JSON.stringify(game.world.applyCommand({ type: 'SetAlert', level } as never))}`);
      if (k === RELOAD) game = (await loadGame(await saveGame(game, { kind: 'manual', ...(game.worldMap === null ? {} : { worldMap: game.worldMap }) } as never))).game;
      if (k === RELOAD && check) checked(game, seen);
      if (k === SETTLE && profile) { await session.post('Profiler.enable'); await session.post('Profiler.start'); }
      const t = performance.now();
      game.step(1);
      const ms = performance.now() - t;
      if (k >= SETTLE) times.push(ms);
      if (check) ask(game, Number(env['SHELTER_ASK'] ?? 0), rand);
      if (HASHES !== undefined) hashes.push(`${game.world.calendar.tick} ${worldHash(game)} ${alertOf(game)} ${game.world.entities.with(C.Labors).length} dwarves ${game.world.entities.with(C.Hostile).length} hostiles`);
    }
    if (profile) profiled((await session.post('Profiler.stop')).profile as never, TICKS);
    session.disconnect();
    const sorted = [...times].sort((a, b) => a - b);
    const at = (q: number): string => (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] as number).toFixed(1);
    say(`${basename(path)}: ${TICKS} ticks after ${SETTLE}: average ${(times.reduce((a, b) => a + b, 0) / TICKS).toFixed(1)} ms a tick, median ${at(0.5)}, 95th ${at(0.95)}, longest ${at(1)}; alert at the end ${alertOf(game)}`);
    if (check) say(`${basename(path)}: asked ${seen.asked} times, found ${seen.found}, differed ${seen.differ}`);
    if (HASHES !== undefined) {
      mkdirSync(HASHES, { recursive: true });
      writeFileSync(`${HASHES}/${basename(path, '.deepholm')}.txt`, `${hashes.join('\n')}\n`);
    }
    expect(times.length).toBe(TICKS);
  });
});
