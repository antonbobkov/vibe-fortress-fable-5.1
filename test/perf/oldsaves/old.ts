/**
 * NOT FOR MASTER: an old save on this code.
 *   node old.mjs check <save> <ticks> <out.jsonl> <side>   loads, plays, watches, saves and loads in the middle
 *   node old.mjs time <save> <ticks> <out.jsonl> <side>    the bare ticks, by the clock
 *   node old.mjs load <save> 0 <out.jsonl> <side>
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { gameSections, loadGame, roundTrip, saveGame } from '@app/game-save';
import { Game } from '@app/game';
import * as screenshot from '@app/screenshot';
import { readJsonSection, readSave, SaveManager } from '@app/save-manager';
import * as saveManager from '@app/save-manager';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import { loadContent } from '@content/loader';
import { MemoryStorage } from '@platform/storage';
import { checkInvariants, watchInvariants } from '../../scenarios/invariants';

const [mode, path = '', ticksArg = '6000', outFile = '', side = ''] = process.argv.slice(2);
const TICKS = Number(ticksArg);
const DAY = 1200;
const registry = loadContent();
const blob = mode === 'all' ? new Uint8Array() : new Uint8Array(readFileSync(path));
const out: Record<string, unknown> = { save: basename(path, '.deepholm'), side, mode };
const why = (e: unknown): string => `${(e as Error).message} | ${((e as Error).stack ?? '').split('\n').slice(1, 7).map((l) => l.trim().replace(/\(.*\//, '(')).join(' < ')}`;

function lost(was: unknown, now: unknown, p: string, o: Map<string, string>): void {
  if (was === null || was === undefined || typeof was !== 'object') return;
  const shape = p.replace(/\d+/g, 'N');
  if (now === null || now === undefined || typeof now !== 'object') { if (!o.has(shape)) o.set(shape, `${p} ${JSON.stringify(was).slice(0, 100)}`); return; }
  if (Array.isArray(was)) {
    if ((now as unknown[]).length !== was.length) { if (!o.has(`${shape} length`)) o.set(`${shape} length`, `${p}: ${was.length} -> ${(now as unknown[]).length}`); return; }
    was.forEach((v, k) => lost(v, (now as unknown[])[k], `${p}.${k}`, o));
    return;
  }
  for (const [k, v] of Object.entries(was)) {
    if (!(k in now)) { if (!o.has(`${shape}.${k}`)) o.set(`${shape}.${k}`, `${p}.${k} ${JSON.stringify(v)?.slice(0, 100)}`); } else lost(v, (now as Record<string, unknown>)[k], `${p}.${k}`, o);
  }
}

async function load(): Promise<Awaited<ReturnType<typeof loadGame>> | null> {
  try {
    const loaded = await loadGame(blob, { registry });
    out['content'] = loaded.content; out['tick'] = loaded.game.tick; out['dwarves'] = loaded.game.world.entities.with(C.Labors).length;
    return loaded;
  } catch (e) {
    out['refused'] = why(e);
    const words = (saveManager as any).errorWords;
    const { Strings } = await import('@ui/strings');
    out['refusedWords'] = words === undefined ? null : words(new Strings(registry), e);
    return null;
  }
}

async function check(): Promise<void> {
  const loaded = await load(); if (loaded === null) return;
  const raw = await readSave(blob);
  const gone = new Map<string, string>();
  const again = new Map(gameSections(loaded.game, { worldMap: loaded.worldMap } as never).map((s) => [s.name, s]));
  for (const name of ['entities', 'fortress', 'systems', 'queues', 'map.buildingAt']) {
    const was = raw.section(name); const now = again.get(name);
    if (was !== undefined && now !== undefined) lost(readJsonSection(was), readJsonSection(now), name, gone);
  }
  out['lost'] = [...gone.values()].slice(0, 50);
  const canvas = (screenshot as any).nullCanvasFactory ?? nullCanvas;
  const storage = new MemoryStorage();
  const game = new Game({ canvas: canvas(1, 1), seed: 'old', registry, createCanvas: canvas, devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, systemReducedMotion: () => true, settingsStore: new SettingsStore(storage), saves: new SaveManager(storage), randomSeed: () => 'old' } as never);
  game.enterLoaded(await game.host.load(blob)); game.render();
  const g = game.host.headless; const e = g.world.entities;
  const t0 = g.tick; const atLoad = new Set(checkInvariants(g).map((f) => `${f.inv}|${f.cls}`));
  let findings: any[] = [];
  const stop = watchInvariants(g, (f) => { findings = f; });
  const seen = new Set<unknown>(game.fortress.log.lines);
  const grew = new Map<any, number>(game.fortress.log.lines.map((l) => [l, l.count]));
  type Say = { n: number; ticks: number[]; text: string; sev: string };
  const says = new Map<string, Say>();
  const stops: string[] = [];
  const still = new Map<number, { at: string; since: number }>(); const stood = new Map<number, any>();
  const gather = new Map<string, any>();
  const jobs: Record<string, number> = { done: 0, cancelled: 0, failed: 0 }; const dead: string[] = [];
  const cancelled: Record<string, number> = {};
  g.world.onEvents((events) => { for (const ev of events as readonly any[]) {
    if (ev.type === 'JobCompleted') jobs['done']! += 1;
    if (ev.type === 'JobCancelled') { jobs['cancelled']! += 1; const k = `${ev.kind ?? ev.jobType ?? ''} ${ev.reason ?? ''}`; cancelled[k] = (cancelled[k] ?? 0) + 1; }
    if (ev.type === 'CreatureDied') { const c = e.get(ev.creatureId ?? ev.id, C.Creature); if (c?.faction === 'fortress' || ev.faction === 'fortress') dead.push(`${g.tick - t0} ${ev.name ?? c?.name ?? ''} ${ev.cause ?? ''}`); }
  } });
  let twin: typeof g | null = null; const parted: number[] = [];
  let at = 0;
  try {
    for (at = 1; at <= TICKS && !game.host.viewOnly; at += 1) {
      if (game.host.speed() === 0) game.host.setSpeed(1);
      game.host.step(1);
      const fresh: any[] = [];
      for (const l of game.fortress.log.lines.slice(-40)) {
        const c = grew.get(l); grew.set(l, l.count);
        if (seen.has(l) && (c === undefined || c === l.count)) continue;
        seen.add(l); fresh.push(l);
        const key = `${(l as any).key ?? ''}: ${l.text.replace(/\d+/g, '#')}`;
        const s = says.get(key) ?? { n: 0, ticks: [], text: l.text, sev: l.severity }; s.n += 1; if (s.ticks.length < 30) s.ticks.push(at); says.set(key, s);
      }
      if (game.host.speed() === 0) stops.push(`${at} ${fresh.map((l) => `${l.severity}: ${l.text}`).join(' / ').slice(0, 200)}`);
      if (at % DAY === 0) { game.render(); await new Promise((r) => setImmediate(r)); }
      if (at % 20 === 0) {
        for (const id of e.with(C.Brain)) {
          const b = e.get(id, C.Brain)!; const c = e.get(id, C.Creature); const p = e.get(id, C.Position);
          if (c?.faction !== 'fortress' || p === undefined || e.get(id, C.Body)?.conscious === false || !e.has(id, C.Labors) || b.activity === 'sleep' || b.behavior === 'patient') { still.delete(id); continue; }
          const where = `${p.x},${p.y},${p.z}`; const s = still.get(id);
          if (s === undefined || s.at !== where) { still.set(id, { at: where, since: at }); continue; }
          if (at - s.since >= DAY) { const w = e.get(id, C.Worker); stood.set(id, { name: c.name, at: where, from: s.since, for: at - s.since, does: `${b.behavior}/${b.activity}`, job: w?.jobId ? (g.world.scheduler.byId('11') as any).board.jobs.get(w.jobId)?.kind ?? w.jobId : 0 }); }
        }
        for (const id of e.with(C.Squad)) {
          const q = e.get(id, C.Squad)! as any; const first = q.orders[0];
          for (const [what, m] of [['gather', q.gather], ['muster', q.muster]] as const) if (m !== undefined && m.closed !== true && g.tick - m.since > 300)
            gather.set(`${what} ${id} ${m.targetId} ${m.since - t0}`, { squad: q.name, what, for: g.tick - m.since, ends: at, prey: registry.table<any>('creatures').byIndex(e.get(m.targetId, C.Creature)?.species ?? 0)?.id });
          if (first?.kind === 'kill') { const k = `kill ${id} ${first.targetId}`; const s = gather.get(k); gather.set(k, { squad: q.name, what: 'kill', from: s?.from ?? at, for: at - (s?.from ?? at), ends: at, members: q.members.length, prey: registry.table<any>('creatures').byIndex(e.get(first.targetId, C.Creature)?.species ?? 0)?.id }); }
        }
        for (const s of ((g.world.scheduler.byId('27') as any)?.serialize()?.sorties ?? []) as any[]) gather.set(`raid ${s.id} ${s.state}`, { what: `raid ${s.state}`, for: g.tick - s.since, ends: at, members: s.members.length, gathered: s.gathered?.length ?? 0, until: s.until, asked: s.asked });
      }
      if (at === Math.floor(TICKS / 2)) {
        twin = roundTrip(g, game.host.worldMap === null ? {} : { worldMap: game.host.worldMap } as never).game;
        out['same'] = twin.hash() === g.hash();
        const file = await saveGame(g, { kind: 'manual', ...(game.host.worldMap === null ? {} : { worldMap: game.host.worldMap }) } as never);
        out['sameFile'] = (await loadGame(file)).game.hash() === g.hash(); out['bytes'] = file.length;
      } else if (twin !== null) {
        twin.step(1);
        if ((at % 300 === 0 || at === TICKS / 2 + 1) && twin.hash() !== g.hash()) { parted.push(at - TICKS / 2); twin = null; }
      }
    }
  } catch (x) { out['threw'] = `at ${at}: ${why(x)}`; }
  stop();
  out['parted'] = parted; out['ended'] = game.host.viewOnly ? at : undefined;
  out['findings'] = findings.map((f) => ({ inv: f.inv, cls: f.cls, n: f.count, from: f.firstTick - t0, to: f.lastTick - t0, old: atLoad.has(`${f.inv}|${f.cls}`), eg: f.samples.slice(0, 2) }));
  out['stood'] = [...stood.values()]; out['gather'] = [...gather.entries()].filter(([, v]) => v.for > 600).map(([k, v]) => ({ k, ...v }));
  out['says'] = [...says.values()].filter((s) => s.n >= 4).sort((a, b) => b.n - a.n).slice(0, 25); out['lines'] = [...says.values()].reduce((a, s) => a + s.n, 0);
  out['stops'] = stops; out['jobs'] = jobs; out['cancelled'] = Object.entries(cancelled).sort((a, b) => b[1] - a[1]).slice(0, 10); out['dead'] = dead;
  const board = (g.world.scheduler.byId('11') as any).board; const blocked: Record<string, number> = {};
  for (const j of board.jobs.values()) if (j.state === 'blocked') { const k = `${j.kind} ${j.blockedReason}`; blocked[k] = (blocked[k] ?? 0) + 1; }
  out['blocked'] = blocked; out['after'] = e.with(C.Labors).length; out['hostiles'] = e.with(C.Hostile).length; out['hash'] = g.hash();
}

function nullCanvas(): never { throw new Error('no null canvas'); }

async function time(): Promise<void> {
  const t = performance.now(); const loaded = await load(); if (loaded === null) return;
  out['loadMs'] = performance.now() - t;
  const g = loaded.game; const ms = new Float64Array(TICKS); const began = performance.now();
  out['forbidden'] = ((g.world.scheduler.byId('03') as any).serialize?.()?.forbiddenTiles ?? []).length;
  if (process.env['COUNT'] !== undefined) {
    // Tiles looked at by the path queue, and by searches that found no way.
    const pf = (g.movement as any).pathing.pathfinder; const graph = pf.graph; let looked = 0; let before = 0; const no = { walks: 0, tiles: 0 };
    const each = graph.forEachEdgeMemo; graph.forEachEdgeMemo = function (...a: any[]) { looked += 1; return each.apply(this, a); };
    const advance = pf.advance; pf.advance = function (...a: any[]) { before = looked; const n = advance.apply(this, a); if (a[0].state === 'failed') { no.walks += 1; no.tiles += looked - before; } return n; };
    out['no'] = no; out['looked'] = (): number => looked;
  }
  try {
    for (let k = 0; k < TICKS; k += 1) { const s = performance.now(); g.step(1); ms[k] = performance.now() - s; if (k % 100 === 99) await new Promise((r) => setImmediate(r)); }
  } catch (x) { out['threw'] = why(x); }
  if (out['looked'] !== undefined) out['looked'] = (out['looked'] as () => number)();
  out['ms'] = performance.now() - began; out['days'] = Array.from({ length: Math.floor(TICKS / DAY) }, (_, d) => ms.slice(d * DAY, (d + 1) * DAY).reduce((a, b) => a + b, 0));
  const sorted = ms.slice().sort(); out['p50'] = sorted[Math.floor(TICKS * 0.5)]; out['p99'] = sorted[Math.floor(TICKS * 0.99)]; out['max'] = sorted[TICKS - 1];
  out['over16'] = ms.filter((x) => x > 16).length; out['after'] = g.world.entities.with(C.Labors).length; out['hostiles'] = g.world.entities.with(C.Hostile).length; out['hash'] = g.hash();
}

/** Every save of a list: loads, is the same saved and loaded again, and runs 20 ticks. */
async function all(): Promise<void> {
  for (const file of readFileSync(path, 'utf8').trim().split('\n')) {
    const row: Record<string, unknown> = { file, side };
    try {
      const { game, content, header } = await loadGame(new Uint8Array(readFileSync(file)), { registry });
      Object.assign(row, { match: content.match, missing: content.missing, seed: header.seed, tick: game.tick, same: roundTrip(game).game.hash() === game.hash() });
      game.step(20); row['ran'] = true;
    } catch (x) { row['threw'] = why(x); }
    appendFileSync(outFile, `${JSON.stringify(row)}\n`);
    await new Promise((r) => setImmediate(r));
  }
  process.exit(0);
}
if (mode === 'all') await all();
const t0 = performance.now();
try { await (mode === 'check' ? check() : mode === 'time' ? time() : load()); } catch (x) { out['threw'] = `outside: ${why(x)}`; }
out['took'] = Math.round(performance.now() - t0);
appendFileSync(outFile, `${JSON.stringify(out)}\n`);
console.log(`${out['side']} ${mode} ${out['save']} ${out['took']} ms ${out['threw'] ?? out['refused'] ?? ''}`);
process.exit(0);
