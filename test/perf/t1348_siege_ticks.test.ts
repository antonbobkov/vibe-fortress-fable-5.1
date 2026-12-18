/**
 * T-1348: what a Year-6 siege's ticks (80 dwarves, 63 hostiles; play-test 25's save) spend their time in, by
 * system and by function, as T-1161's reference breakdown reads the reference fortress's. `SIEGE_SAVE` names the
 * save (default `test/fixtures/siege-late-p4.deepholm`), `SIEGE_TICKS` the ticks timed after `SIEGE_SETTLE`.
 *
 * Adapted from T-1161: what the reference fortress's slow ticks at 4× spend their time in. One pass times every system's tick and
 * handlers, the core's connectivity pass (the moves, the path queue, the relabel) and the rest, and names each tick
 * over `SLOW_MS`; a second pass replays the same ticks with `node:inspector`'s sampling profiler on only those ticks and
 * prints the functions with the most self and total time, the new day's ticks apart from the others.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/reference_ticks_breakdown.test.ts
 *     -f perf_env="REFERENCE_TICKS=3000"
 *   (`REFERENCE_PROFILE=110,120,130 REFERENCE_PROFILE_POOL=1`: those ticks after the load profiled together;
 *   `REFERENCE_BREAKDOWN_PASSES=3`: the timed pass made three times, each on a fresh load, and the last one's slow ticks
 *   named, with the code compiled as the later passes of `reference_ticks.test.ts` find it.)
 */
import { Session } from 'node:inspector/promises';
import { describe, expect, it } from 'vitest';
import { worldHash, type HeadlessGame } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { TICKS_PER_DAY } from '@core/constants';
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';

const TICKS = Number(process.env['SIEGE_TICKS'] ?? 600);
const SETTLE = Number(process.env['SIEGE_SETTLE'] ?? 100);
const SAVE = process.env['SIEGE_SAVE'] ?? 'test/fixtures/siege-late-p4.deepholm';
const ensureScriptedReference = async (now: () => number): Promise<HeadlessGame> => (await loadGame(readFileSync(SAVE), { now })).game;
const SLOW_MS = Number(process.env['SIEGE_SLOW_MS'] ?? 15);
/** `REFERENCE_PROFILE_POOL=1`: the named ticks' profiles pooled, not each apart. */
const POOL = process.env['REFERENCE_PROFILE_POOL'] === '1';
/** How many times the timed pass is made; the last one's slow ticks are named. */
const PASSES = Number(process.env['REFERENCE_BREAKDOWN_PASSES'] ?? 1);

type Parts = Map<string, number>;

/** Wraps the systems and the core passes of `game` so that each tick's parts add into `parts`. */
function instrument(game: HeadlessGame, now: () => number, parts: () => Parts): void {
  const add = (key: string, ms: number): void => { const p = parts(); p.set(key, (p.get(key) ?? 0) + ms); };
  for (const system of game.world.scheduler.inOrder()) {
    const tick = system.tick.bind(system);
    const handle = system.handle.bind(system);
    system.tick = (ctx: TickContext): void => { const t = now(); tick(ctx); add(`${system.id}.tick`, now() - t); };
    system.handle = (event: GameEvent, ctx: TickContext): void => {
      const t = now(); handle(event, ctx); add(`${system.id}.on ${event.type}`, now() - t);
    };
  }
  const pass = game.world.connectivityPass;
  game.world.connectivityPass = (): void => { const t = now(); pass?.(); add('core.connectivityPass', now() - t); };
  const end = game.pathing.onTickEnd.bind(game.pathing);
  game.pathing.onTickEnd = (): void => { const t = now(); end(); add('core.relabel (in the pass)', now() - t); };
}

interface ProfileNode {
  readonly id: number;
  readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
  readonly children?: readonly number[];
}
interface Profile { readonly nodes: readonly ProfileNode[]; readonly samples: readonly number[]; readonly timeDeltas: readonly number[] }

const frameName = (f: ProfileNode['callFrame']): string =>
  `${f.functionName || '(anonymous)'} ${(f.url.split('/').pop() ?? '').split('?')[0]}:${f.lineNumber + 1}`;

/** Self and total ms by function over several profiles. */
function accumulate(p: Profile, self: Map<string, number>, total: Map<string, number>): void {
  const byId = new Map(p.nodes.map((n) => [n.id, n] as const));
  const parent = new Map<number, number>();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  p.samples.forEach((id, k) => {
    const ms = (p.timeDeltas[k] ?? 0) / 1000;
    const node = byId.get(id);
    if (node === undefined) return;
    const name = frameName(node.callFrame);
    self.set(name, (self.get(name) ?? 0) + ms);
    const seen = new Set<string>();
    for (let at: number | undefined = id; at !== undefined; at = parent.get(at)) {
      const n = byId.get(at);
      if (n === undefined) break;
      const nm = frameName(n.callFrame);
      if (seen.has(nm)) continue;
      seen.add(nm);
      total.set(nm, (total.get(nm) ?? 0) + ms);
    }
  });
}

const top = (m: Map<string, number>, n: number, runs: number): string[] => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)
  .map(([name, ms]) => `  ${(ms / runs).toFixed(2).padStart(8)} ms/tick  ${name}`);

describe('T-1348 perf: a late siege\'s ticks by part', () => {
  it('names what the slow ticks spend their time in', async () => {
    const now = (): number => performance.now();
    // Pass 1: the parts of every tick (made `PASSES` times; the last one is kept).
    let game: HeadlessGame | null = null;
    let slow: { k: number; tick: number; ms: number; parts: Parts }[] = [];
    let totalMs = 0;
    let allParts: Parts = new Map();
    for (let pass = 0; pass < PASSES; pass += 1) {
      game = await ensureScriptedReference(now);
      game.step(SETTLE);
      let current: Parts = new Map();
      instrument(game, now, () => current);
      slow = [];
      totalMs = 0;
      allParts = new Map();
      for (let k = 0; k < TICKS; k += 1) {
        current = new Map();
        const tick = game.world.calendar.tick;
        const t = now();
        game.step(1);
        const ms = now() - t;
        totalMs += ms;
        for (const [key, v] of current) allParts.set(key, (allParts.get(key) ?? 0) + v);
        if (ms > SLOW_MS) slow.push({ k, tick, ms, parts: current });
      }
    }
    const lines: string[] = [];
    for (const [key, ms] of [...allParts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) lines.push(`  all ticks: ${(ms / TICKS).toFixed(3)} ms/tick ${key}`);
    for (const s of slow) {
      const parts = [...s.parts.entries()].filter(([, ms]) => ms >= 0.5).sort((a, b) => b[1] - a[1])
        .map(([key, ms]) => `${key} ${ms.toFixed(1)}`);
      lines.push(`tick +${SETTLE + s.k + 1} (world ${s.tick}${s.tick % TICKS_PER_DAY === 0 ? ', new day' : ''}): ${s.ms.toFixed(1)} ms: ${parts.join(', ')}`);
    }
    // The average tick (instrumented) says how fast the runner is; the hash that the ticks decided as before.
    console.log(`siege_ticks_breakdown: ${SAVE}: ${slow.length} ticks over ${SLOW_MS} ms of ${TICKS}${PASSES > 1 ? ` (pass ${PASSES} of ${PASSES})` : ''}, average ${(totalMs / TICKS).toFixed(2)} ms, hash ${worldHash(game as HeadlessGame)}\n${lines.join('\n')}`);

    // Pass 2: the same ticks again, profiled: each of `REFERENCE_PROFILE`'s ticks (after the load) apart, or else the
    // slow ticks pooled, the new day's apart from the others.
    const again = await ensureScriptedReference(now);
    again.step(SETTLE);
    const named = (process.env['REFERENCE_PROFILE'] ?? '').split(',').filter((t) => t.trim() !== '').map((t) => Number(t) - SETTLE - 1);
    const wanted = new Set(named.length > 0 ? named : slow.map((s) => s.k));
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.setSamplingInterval', { interval: 50 });
    const groups = new Map<string, { self: Map<string, number>; total: Map<string, number>; runs: number }>();
    for (let k = 0; k < TICKS; k += 1) {
      if (!wanted.has(k)) { again.step(1); continue; }
      const label = named.length > 0 ? (POOL ? 'the named ticks' : `tick +${SETTLE + k + 1}`) : again.world.calendar.tick % TICKS_PER_DAY === 0 ? 'new day' : 'other slow';
      const into = groups.get(label) ?? { self: new Map<string, number>(), total: new Map<string, number>(), runs: 0 };
      groups.set(label, into);
      await session.post('Profiler.start');
      again.step(1);
      const { profile } = (await session.post('Profiler.stop')) as { profile: Profile };
      accumulate(profile, into.self, into.total);
      into.runs += 1;
    }
    session.disconnect();
    for (const [label, g] of groups) {
      for (const m of [g.self, g.total]) for (const key of [...m.keys()]) if (/node:inspector|^\(root\)|util:47|breakdown\.test/.test(key)) m.delete(key);
      console.log([`${label} (${g.runs}), self time:`, ...top(g.self, 30, g.runs), `${label}, total time:`, ...top(g.total, 60, g.runs)].join('\n'));
    }
    expect(slow.length).toBeGreaterThanOrEqual(0);
  }, 1_200_000);
});
