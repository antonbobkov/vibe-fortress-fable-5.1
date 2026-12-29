/**
 * T-1854: raids and sieges fought again and again from the tick they arrive (docs/work/T-1854-raids-and-sieges-kill-more.md, The plan).
 * A probe, on the branch t-siege-cause only. `R_GAMES` names the games, comma-separated, `R_AT_ONCE` (4) at once, each a process of its own:
 *
 *   hall:<seed>:<peril>:<years>:<tree>[:<from>-<to>]   the script's hall on the code of `tree` (`new`, or a commit): at each raid or siege
 *                                                 (from day `from` to `to`) a save and the script's commands of four days, into out/states
 *   replay:<k>/<n>:<set>:<tree>:<arms>:<times>    every n-th state of `set` (a prefix of its file's name) of the branch t-siege-cause-states, on the
 *                                                 code of `tree`, `times` times in each of `arms` (+ between them; `on` is the game as it is)
 */
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections, loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const GAMES = (process.env['R_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['R_ONE'] ?? '';
const OUT = process.env['R_OUT'] ?? resolve('out');
const STATES = process.env['R_STATES'] ?? resolve('../siege-states');
const FILE = 'test/perf/t1854_siege_replay.test.ts';
/** How long a fight is followed, and how long after its party has gone. */
const FOLLOW = 4 * TICKS_PER_DAY;
const AFTER = TICKS_PER_DAY / 2;

type Ev = Record<string, unknown> & { type: string };
type Cmd = { type: string; level?: string };
interface Said { readonly at: number; readonly via: 'apply' | 'submit'; readonly cmd: Cmd }
interface State { name: string; tree: string; hall: string; peril: number; day: number; tick: number; party: number; kind: string; size: number; aim: string; commands: Said[]; until: number }

const dayOf = (tick: number): number => Math.floor(tick / TICKS_PER_DAY) + 1;
const nameOf = (one: string): string => one.replaceAll(/[:/+]/g, '_');
const folkOf = (game: HeadlessGame): number[] => {
  const { entities } = game.world;
  return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
};

/** A hall played by the script, with a save and the script's commands at each raid and siege. */
async function hall(seed: string, peril: number, years: number, tree: string, from: number, to: number): Promise<void> {
  mkdirSync(`${OUT}/states`, { recursive: true });
  const w = threeYearsWorld(seed, peril);
  const { game } = w;
  const { world } = game;
  const open: State[] = [];
  const deaths: [number, string][] = [];
  /** `R_YES`: the week's sweep said yes to every offer; its halls come out the same only if this one does so too, in the same places. */
  const yes: Record<string, unknown>[] = [];
  const offers: Record<string, (e: Ev) => Record<string, unknown>> = process.env['R_YES'] === undefined ? {} : {
    MidwinterOffered: () => ({ type: 'AnswerMidwinter', answer: 'yes' }), TravellerOffered: () => ({ type: 'AnswerTraveller', answer: 'yes' }), GuestCame: () => ({ type: 'AnswerGuest', answer: 'yes' }),
    RaidersOffer: (e) => ({ type: 'AnswerRaiders', partyId: e['partyId'], answer: 'yes' }), InspirationOffered: (e) => ({ type: 'AnswerInspiration', inspirationId: e['inspirationId'], answer: 'yes' }) };
  let arrived: Ev[] = [];
  let inTick = false;
  const say = (via: Said['via'], cmd: unknown): void => { if (!inTick) for (const s of open) if (game.tick < s.until) s.commands.push({ at: game.tick, via, cmd: structuredClone(cmd) as Cmd }); };
  const [step, apply, submit] = [world.step, world.applyCommand, world.submit];
  world.applyCommand = (c): ReturnType<typeof apply> => { say('apply', c); return apply.call(world, c); };
  world.submit = (c): void => { say('submit', c); submit.call(world, c); };
  world.onEvents((batch) => {
    for (const e of batch as unknown as Ev[]) {
      const offer = offers[e.type];
      if (offer !== undefined) yes.push(offer(e));
      if (e.type === 'RaidArrived' && (e['kind'] === 'raid' || e['kind'] === 'siege') && dayOf(game.tick) >= from && dayOf(game.tick) <= to) arrived.push(e);
      if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id === 'dwarf') deaths.push([game.tick, String(e['cause'])]);
    }
  });
  const saves: Promise<void>[] = [];
  world.step = (): void => {
    inTick = true;
    try { step.call(world); } finally { inTick = false; }
    for (const e of arrived.splice(0)) {
      const state: State = { name: `${tree.slice(0, 5)}_${seed.replace('three-years-', '')}_${String(e['kind'])}_${dayOf(game.tick)}`, tree, hall: seed, peril, day: dayOf(game.tick), tick: game.tick, party: Number(e['partyId']),
        kind: String(e['kind']), size: Number(e['size']), aim: String(e['aim'] ?? ''), commands: [], until: game.tick + FOLLOW };
      open.push(state);
      const sections = gameSections(game);
      const header = gameHeader(game, 'manual');
      saves.push(writeSave(header, sections, compressor).then((blob) => { writeFileSync(`${OUT}/states/${state.name}.deepholm`, blob); }));
    }
    for (const s of open.filter((x) => game.tick >= x.until)) { writeFileSync(`${OUT}/states/${s.name}.json`, JSON.stringify({ ...s, dead: deaths.filter(([t]) => t > s.tick && t <= s.until).length })); open.splice(open.indexOf(s), 1); }
  };
  const state = setupThreeYearsFortress(w);
  const end = Math.min(years * TICKS_PER_YEAR, (to + 4) * TICKS_PER_DAY);
  while (w.tick < end && folkOf(game).length > 0) {
    playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, end - w.tick, TICKS_PER_YEAR - (w.tick % TICKS_PER_YEAR)));
    await Promise.all(saves.splice(0));
    for (const c of yes.splice(0)) world.applyCommand(c as never);
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }
  await Promise.all(saves);
  for (const s of open) writeFileSync(`${OUT}/states/${s.name}.json`, JSON.stringify({ ...s, dead: deaths.filter(([t]) => t > s.tick).length }));
  writeFileSync(`${OUT}/${nameOf(`${seed}_${tree}`)}.json`, JSON.stringify({ seed, tree, end: w.tick, folk: folkOf(game).length, deaths, hash: game.hash() }));
}

interface Seen { x: number; y: number; z: number; out: boolean; soldier: boolean; duty: boolean; does: string; awake: boolean }

/** One fight from its save, combat's stream of chance moved on by `luck` draws. */
export async function fight(s: State, arm: string, luck: number): Promise<Record<string, unknown>> {
  const flags = globalThis as { T1854_OFF?: string };
  // `sally` and `sallystair`: every squad is sent at the party with a kill order, looked at again every 100 ticks, without and with the stair rule.
  const sally = arm.startsWith('sally');
  flags.T1854_OFF = arm === 'sallystair' ? 'stair' : arm;
  const { game } = await loadGame(new Uint8Array(readFileSync(`${STATES}/${s.name}.deepholm`)), { compress: compressor });
  const { world, map } = game;
  const { entities } = world;
  for (let k = 0; k < luck * 7; k += 1) world.rngFor('16').nextU32();
  const party = (): { members: number[]; state: string; outcome?: string; aim?: unknown } | undefined => entities.get(s.party as never, C.Party) as never;
  if (arm === 'aim') { const P = party(); if (P !== undefined) delete P.aim; }
  const start = game.tick;
  const seen = new Map<number, Seen>();
  const hit = new Map<number, [number, string]>();
  const dead: Record<string, unknown>[] = [];
  const marks: Record<string, number> = {};
  const mark = (what: string): void => { marks[what] ??= game.tick - start; };
  let foes = 0;
  let holds = 0;
  let few = 0;
  let gone = -1;
  let outcome = '';
  const table = game.registry.table<{ id: string }>('creatures');
  const look = (): void => {
    for (const id of folkOf(game)) {
      const p = entities.get(id as never, C.Position);
      const b = entities.get(id as never, C.Brain);
      if (p === undefined) continue;
      const soldier = entities.get(id as never, C.Soldier);
      seen.set(id, { x: p.x, y: p.y, z: p.z, out: map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor), soldier: soldier !== undefined, duty: soldier?.onDuty === true, does: `${b?.behavior ?? ''}/${b?.activity ?? ''}`, awake: entities.get(id as never, C.Body)?.conscious !== false });
    }
    for (const id of party()?.members ?? []) {
      const p = entities.get(id as never, C.Position);
      if (p === undefined || map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor)) continue;
      mark('indoors');
      mark(`z${p.z}`);
    }
  };
  world.onEvents((batch) => {
    for (const e of batch as unknown as Ev[]) {
      if (e.type === 'DamageDealt') hit.set(Number(e['defenderId']), [game.tick - start, table.byIndex(entities.get(Number(e['attackerId']) as never, C.Creature)?.species ?? -1)?.id ?? '']);
      else if (e.type === 'DoorBroken') mark(`door ${String(e['by'])}`);
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === s.party) { gone = game.tick; outcome = String(e['outcome']); }
      else if (e.type === 'CreatureDied') {
        const kind = table.byIndex(Number(e['species']))?.id;
        if (kind === 'dwarf' && e['faction'] === 'fortress') dead.push({ at: game.tick - start, id: Number(e['id']), cause: e['cause'], hit: hit.get(Number(e['id'])), ...seen.get(Number(e['id'])) });
        else if (String(e['faction']).startsWith('hostile')) foes += 1;
      }
    }
  });
  look();
  const folk = folkOf(game).length;
  const soldiers = [...seen.values()].filter((x) => x.soldier).length;
  const queue = [...s.commands];
  const held: Said[] = [];
  const give = (c: Said): void => { const cmd = structuredClone(c.cmd) as never; try { if (c.via === 'apply') world.applyCommand(cmd); else world.submit(cmd); } catch { mark('refused'); } };
  while (game.tick < start + FOLLOW && (gone < 0 || game.tick < gone + AFTER) && folkOf(game).length > 0) {
    while (queue.length > 0 && queue[0]!.at <= game.tick) {
      const c = queue.shift()!;
      // The all-clear waits until the party has gone.
      if (c.cmd.type === 'SetAlert' && c.cmd.level === 'calm' && gone < 0) held.push(c); else { if (c.cmd.type === 'SetAlert') held.length = 0; give(c); }
    }
    if (gone >= 0) for (const c of held.splice(0)) give(c);
    if (sally && gone < 0 && (game.tick - start) % 100 === 50) {
      const target = (party()?.members ?? []).find((m) => entities.has(m as never, C.Position) && entities.get(m as never, C.Body)?.conscious !== false && entities.get(m as never, C.Hostile)?.stealthed !== true);
      if (target !== undefined) for (const q of entities.with(C.Squad)) {
        if ((entities.get(q, C.Squad)?.members.length ?? 0) === 0) continue;
        world.applyCommand({ type: 'SquadOrder', squadId: q, order: { kind: 'cancel' } } as never);
        world.applyCommand({ type: 'SquadOrder', squadId: q, order: { kind: 'kill', targetId: target } } as never);
      }
    }
    world.step();
    for (const q of entities.with(C.Squad)) { const e = (entities.get(q, C.Squad) as { stairEnd?: { seen: number; closed?: boolean; few?: boolean } } | undefined)?.stairEnd; if (e !== undefined && game.tick - e.seen <= 1 && e.closed !== true) { if (e.few === true) few += 1; else holds += 1; } }
    if ((game.tick - start) % 5 === 0) look();
  }
  flags.T1854_OFF = '';
  return { state: s.name, hall: s.hall, peril: s.peril, day: s.day, kind: s.kind, size: s.size, aim: s.aim, arm, luck, folk, soldiers, n: dead.length, foes, holds, few, outcome, ticks: game.tick - start, marks, dead };
}

async function replay(part: string, set: string, tree: string, arms: string, times: number): Promise<void> {
  const [k, n] = part.split('/').map(Number) as [number, number];
  const names = readdirSync(STATES).filter((f) => f.startsWith(set) && f.endsWith('.json')).sort().filter((_, i) => i % n === k);
  const rows: Record<string, unknown>[] = [];
  for (const f of names) {
    const s = JSON.parse(readFileSync(`${STATES}/${f}`, 'utf8')) as State & { dead: number };
    for (const arm of arms.split('+')) for (let luck = 0; luck < times; luck += 1) {
      try { rows.push({ tree, first: s.dead, ...(await fight(s, arm, luck)) }); } catch (e) { rows.push({ tree, state: s.name, arm, luck, failed: String((e as Error).stack).slice(0, 800) }); }
    }
    writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify(rows));
  }
}

/** The folder of a tree: this one, or a commit of the repository fetched beside it with this file put in. */
function treeAt(id: string): string {
  if (id === 'new') return process.cwd();
  const dir = resolve(`../siege-${id}`);
  if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', id], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
    symlinkSync(resolve('node_modules'), `${dir}/node_modules`);
    copyFileSync(FILE, `${dir}/${FILE}`);
  }
  return dir;
}

describe('T-1854, raids and sieges again', () => {
  it.skipIf(ONE === '')('plays R_ONE', async () => {
    mkdirSync(OUT, { recursive: true });
    const [kind = '', a = '', b = '', c = '', d = '', e = ''] = ONE.split(':');
    if (kind === 'hall') { const [from = 1, to = 99_999] = e === '' ? [] : e.split('-').map(Number); await hall(a, Number(b), Number(c), d, from, to); }
    else await replay(a, b, c, d, Number(e));
  }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of R_GAMES', async () => {
    mkdirSync(OUT, { recursive: true });
    if (GAMES.some((g) => g.startsWith('replay')) && !existsSync(STATES)) {
      execFileSync('git', ['fetch', '--depth', '1', 'origin', 't-siege-cause-states'], { stdio: 'inherit' });
      execFileSync('git', ['worktree', 'add', '--detach', STATES, 'FETCH_HEAD'], { stdio: 'inherit' });
    }
    const queue = GAMES.map((name) => ({ name, dir: treeAt(name.split(':')[name.startsWith('hall') ? 4 : 3] ?? 'new') }));
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['R_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const { name, dir } = one;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays R_ONE'], { cwd: dir, env: { ...process.env, R_ONE: name, R_OUT: OUT, R_STATES: STATES } });
          child.stdout.pipe(log, { end: false });
          child.stderr.pipe(log, { end: false });
          child.on('close', (c) => { log.end(); done(c); });
        });
        console.log(`[game] ${name} ${String(code)} ${Math.round((Date.now() - t0) / 1000)} s`);
        if (code !== 0) failed.push(name);
      }
    }));
    expect(failed, 'games that failed').toEqual([]);
  }, 18_000_000);

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(FOLLOW).toBe(4800); });
});
