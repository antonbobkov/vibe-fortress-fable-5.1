/**
 * Soldiers at their posts below hold the front gate open: how often, and what the mend does. On t-soldiers-measure only.
 *
 *   T_GAMES=<k>/<n>:<set>[:<ways>[:<trials>]],…   every n-th saved fight whose name begins with `set` (`new_`, `traps_`, `plain_`, `hand_`; `all`);
 *                                                  ways joined by `+`: `d` Hearth and every squad on Active, `h` the script's own orders
 *                                                  with its all-clear held back till the party is gone
 * Each fight is played twice by the old rule, with its squads and without. Where the new rule would have judged a door otherwise at any look, it is
 * played `trials` times by each rule. T_EVERY=1 plays every fight so, whether the rule acts or not.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';

const GAMES = (process.env['T_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['T_ONE'] ?? '';
const OUT = process.env['T_OUT'] ?? resolve('out');
const DIRS = (process.env['T_DIRS'] ?? `${resolve('../st-door')},${resolve('../st-traps')}`).split(',');
const FOLLOW = 6 * TICKS_PER_DAY;
const DEFENCE = new Set(['SetAlert', 'SetDoorMode', 'SetHatchMode', 'SquadOrder', 'SetSquadMode']);

type Ev = Record<string, unknown> & { type: string };
type Cmd = { type: string; level?: string; mode?: string };
interface Said { readonly at: number; readonly via: 'apply' | 'submit'; readonly cmd: Cmd }
interface State { name: string; dir: string; hall: string; peril: number; day: number; tick: number; party: number; kind: string; size: number; commands: Said[] }
interface Door { layer: number; lockedAt: number; /** Looks at which it was held: by somebody outdoors, only by somebody indoors, and only by those the new rule leaves out. */ out: number; indoors: number; below: number; soldiersBelow: number; /** Looks at which only soldiers held it, one at least outdoors. */ soldiersOut: number; /** Ticks past the grace with the door not locked. */ late: number }
const opens = (c: Cmd): boolean => (c.type === 'SetAlert' && c.level !== 'hearth') || ((c.type === 'SetDoorMode' || c.type === 'SetHatchMode') && c.mode !== 'locked' && c.mode !== 'lock_on_alert');
const nameOf = (one: string): string => one.replaceAll(/[:/+]/g, '_').slice(0, 150);

function states(set: string): State[] {
  const seen = new Set<string>();
  const out: State[] = [];
  for (const dir of DIRS) for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    if (!/^(new|traps|plain|hand)_/.test(f) || seen.has(f) || (set !== 'all' && !f.startsWith(set))) continue;
    seen.add(f);
    const s = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as State;
    out.push({ ...s, name: f.slice(0, -5), dir });
  }
  return out;
}

async function fight(s: State, way: string, arm: 'old' | 'new' | 'none', luck: number): Promise<Record<string, unknown>> {
  const T: { old: boolean; see?: (tile: number, was: number[], is: number[]) => void } = { old: arm !== 'new' };
  (globalThis as { T_GATE?: unknown }).T_GATE = undefined;
  const { game } = await loadGame(new Uint8Array(readFileSync(`${s.dir}/${s.name}.deepholm`)), { compress: compressor });
  const { world, map } = game;
  const { entities } = world;
  const start = game.tick;
  const now = (): number => game.tick - start;
  for (let k = 0; k < luck * 7; k += 1) world.rngFor('16').nextU32();
  type Squad = { id: number; members: number[] };
  const squads = (): readonly Squad[] => world.readers.of<{ squads(): readonly Squad[] }>('16').squads();
  const soldiers = new Set(squads().flatMap((q) => q.members));
  const folk = (): number[] => entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  const outdoors = (id: number): boolean => { const p = entities.get(id as never, C.Position); return p !== undefined && map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor); };
  const began = folk().length;
  const dwarf = new Set<number>(folk());
  type B = { id: number; mode?: string; state: string; origin: number; settings: Record<string, unknown> };
  const store = Object.values(world.scheduler.byId('14') as unknown as Record<string, unknown>).find((v) => typeof (v as { alertLayers?: unknown } | null)?.alertLayers === 'function') as unknown as { all(): number[]; get(id: number): B | undefined; alertGateSides(): { gates: Map<number, { layer: number }> } | undefined };
  const doors: Record<string, Door> = {};
  const gates = store.alertGateSides()?.gates;
  const at = (tile: number): string => { const p = map.unpack(tile as never); return `${p.x},${p.y},${p.z}`; };
  const door = (tile: number): Door => (doors[at(tile)] ??= { layer: gates?.get(tile)?.layer ?? -1, lockedAt: -1, out: 0, indoors: 0, below: 0, soldiersBelow: 0, soldiersOut: 0, late: 0 });
  let acts = -1;
  T.see = (tile, was, is): void => {
    const d = door(tile);
    if (was.length > 0 && is.length === 0) { d.below += 1; if (was.some((id) => soldiers.has(id))) d.soldiersBelow += 1; if (acts < 0) acts = now(); }
    if (is.length > 0) { if (is.some(outdoors)) { d.out += 1; if (is.every((id) => soldiers.has(id))) d.soldiersOut += 1; } else d.indoors += 1; }
  };
  (globalThis as { T_GATE?: unknown }).T_GATE = T;
  const dead: { at: number; soldier: boolean; open: boolean; alone: boolean }[] = [];
  const last = new Map<number, boolean>();
  let ended = -1; let sprung = false; let shutOut = 0; let raisedAt = -1; let refused = 0;
  world.onEvents((batch) => {
    for (const e of batch as unknown as Ev[]) {
      const id = Number(e['id']);
      if (e.type === 'CreatureDied' && dwarf.has(id)) dead.push({ at: now(), soldier: soldiers.has(id), open: last.get(id) ?? false, alone: false });
      else if (e.type === 'AlertChanged' && e['to'] === 'hearth' && raisedAt < 0) raisedAt = now();
      else if (e.type === 'FortressShutOut') shutOut += 1;
      else if (Number(e['partyId']) === s.party) { if (e.type === 'AmbushSprung') sprung = true; else if (e.type === 'RaidEnded') ended = now(); }
    }
  });
  if (arm === 'none') for (const q of [...squads()]) world.applyCommand({ type: 'DisbandSquad', squadId: q.id } as never);
  const queue = [...(s.commands ?? [])].filter((c) => !(arm === 'none' && c.cmd.type.includes('Squad')));
  const held: Said[] = [];
  const give = (c: Said): void => { try { if (c.via === 'apply') world.applyCommand(structuredClone(c.cmd) as never); else world.submit(structuredClone(c.cmd) as never); } catch { refused += 1; } };
  let alarm = false; let calm = false; let unheard = 0; let inside = -1; let most = 0; let outAtLock = -1;
  while (now() < FOLLOW && (ended < 0 || now() < ended + TICKS_PER_DAY / 2) && folk().length > 0) {
    while (queue.length > 0 && queue[0]!.at <= game.tick) {
      const c = queue.shift()!;
      if (ended < 0 && DEFENCE.has(c.cmd.type)) { if (way === 'd') continue; if (held.length > 0 || opens(c.cmd)) { held.push(c); continue; } }
      give(c);
    }
    const known = s.kind !== 'ambush' || sprung;
    if (way === 'h') {
      if (ended >= 0) for (const c of held.splice(0)) give(c);
      else if (known && world.fortress.alert !== 'hearth') { unheard += 1; if (unheard === 20) world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never); } else unheard = 0;
    } else if (!alarm && known) {
      alarm = true;
      world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
      for (const q of squads()) world.applyCommand({ type: 'SetSquadMode', squadId: q.id, mode: 'active' } as never);
    } else if (alarm && !calm && ended >= 0) { calm = true; world.applyCommand({ type: 'SetAlert', level: 'calm' } as never); }
    world.step();
    if (world.fortress.alert === 'hearth') {
      for (const id of store.all()) {
        const b = store.get(id);
        if (b?.mode !== 'lock_on_alert' || b.state !== 'built') continue;
        const d = door(b.origin);
        if (b.settings['alertLocked'] === true) { if (d.lockedAt < 0) { d.lockedAt = now(); if (d.layer === 0 && outAtLock < 0) outAtLock = folk().filter(outdoors).length; } } else if (raisedAt >= 0 && now() - raisedAt > 420) d.late += 1;
      }
    }
    if (now() % 10 === 0) for (const id of dwarf) if (entities.has(id as never, C.Position)) last.set(id, outdoors(id));
    if (now() % 5 === 0 && ended < 0) {
      const P = entities.get(s.party as never, C.Party);
      const n = (P?.members ?? []).filter((m) => entities.has(m, C.Position) && entities.alive(m) && !outdoors(m) && entities.get(m, C.Hostile)?.nerveLost !== true && (entities.get(m, C.Creature)?.cagedIn ?? 0) === 0).length;
      if (n > 0 && inside < 0) inside = now();
      most = Math.max(most, n);
    }
  }
  (globalThis as { T_GATE?: unknown }).T_GATE = undefined;
  return { state: s.name, hall: s.hall, peril: s.peril, day: s.day, kind: s.kind, size: s.size, way, arm, luck, folk: began, soldiers: soldiers.size, n: dead.length, dead, acts, doors, raisedAt, inside, mostInside: most, outAtLock, shutOut, ended, refused, hash: game.hash() };
}

async function play(part: string, set: string, ways: string, trials: number): Promise<void> {
  const [k, n] = part.split('/').map(Number) as [number, number];
  const rows: Record<string, unknown>[] = [];
  for (const s of states(set).filter((_, i) => i % n === k)) for (const way of ways.split('+')) {
    if (way === 'h' && s.name.startsWith('hand_')) continue;
    const go = async (arm: 'old' | 'new' | 'none', luck: number): Promise<Record<string, unknown>> => {
      let row: Record<string, unknown>;
      try { row = await fight(s, way, arm, luck); } catch (e) { row = { state: s.name, way, arm, luck, failed: String((e as Error).stack).slice(0, 800) }; }
      rows.push(row);
      return row;
    };
    const first = [await go('old', 0), await go('old', 1)];
    await go('none', 0); await go('none', 1);
    if (process.env['T_EVERY'] === '1' || first.some((r) => Number(r['acts']) >= 0)) {
      for (let luck = 2; luck < trials; luck += 1) await go('old', luck);
      for (let luck = 0; luck < trials; luck += 1) await go('new', luck);
    }
    writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify(rows));
  }
  writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify(rows));
}

it.skipIf(ONE === '')('plays T_ONE', async () => {
  mkdirSync(OUT, { recursive: true });
  const [part = '', set = '', ways = 'd+h', trials = '6'] = ONE.split(':');
  await play(part, set, ways, Number(trials));
}, 18_000_000);

it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of T_GAMES', async () => {
  mkdirSync(OUT, { recursive: true });
  if (process.env['T_DIRS'] === undefined) for (const [dir, branch] of [[DIRS[0]!, 't-open-door-states'], [DIRS[1]!, 't-traps-states']] as const) if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', branch], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
  }
  const queue = [...GAMES];
  const failed: string[] = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
      const name = one;
      const code = await new Promise<number | null>((done) => {
        const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
        const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/soldiers_door.test.ts', '-t', 'plays T_ONE'], { env: { ...process.env, T_ONE: name, T_OUT: OUT, T_DIRS: DIRS.join(',') } });
        child.stdout.pipe(log, { end: false });
        child.stderr.pipe(log, { end: false });
        child.on('close', (x) => { log.end(); done(x); });
      });
      if (code !== 0) failed.push(name);
    }
  }));
  expect(failed, 'games that failed').toEqual([]);
}, 18_000_000);

it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(FOLLOW).toBe(7200); });
