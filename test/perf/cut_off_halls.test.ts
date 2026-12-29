/**
 * T-1867, T-1868: halls of the play-tests played on by a plain player, on this code and on older commits', to set a rule about
 * work that was cut off, or about animals that leave, beside the code without it. The player answers yes, sounds the Hearth
 * alert while a raid is on the map and for one day every four weeks (so that doors shut and open again), and marks trees and
 * shrubs every week. What is counted and what decides: `reports/audits/2026-12-29-cut-off-work.md`.
 *
 *   H_GAMES=<save>|<nudge>|<days>|<tree>,...   `tree`: `new` (this code) or the full id of a pushed commit; `nudge`: that many stones laid by first
 *   H_AT_ONCE=4   each in a process of its own; each writes `out/<game>.json`
 *
 * The saves are not in the repository: a branch for measuring alone carries them.
 */
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import { compressor } from '@platform/compress';
import type { Job, JobBoard } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState, fromSaved } from '@ui/ui-state';
import { strings } from '../unit/ui/ui-fixture';

const GAMES = (process.env['H_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['H_ONE'] ?? '';
const OUT = process.env['H_OUT'] ?? resolve('out');
const FILE = 'test/perf/cut_off_halls.test.ts';
const nameOf = (one: string): string => { const [save = '', nudge = '', , tree = ''] = one.split('|'); return `${basename(save, '.deepholm')}_${nudge}_${tree.slice(0, 9)}`; };
const DRILL_DAYS = 28;
const ALERT_DAYS = 4;

/** One hall played on: the player and the counts. */
class Play {
  readonly rows: Record<string, unknown>[] = [];
  readonly deaths: [number, string, string][] = [];
  /** Per job whose way came back: hours cut, ticks till it was open, till somebody took it (-1: not in the time played), its type. */
  readonly back: { type: string; cut: number; open: number; taken: number }[] = [];
  readonly hints: [number, string][] = [];
  /** Cut off jobs (once each), and of them those that stood open, untold, for more than a day. */
  cutJobs = 0;
  untold = 0;
  readonly left: Record<string, number> = {};
  readonly vanished: Record<string, number> = {};
  /** By where it vanished: with a dwarf within 20 tiles in sight of it. */
  seenVanish = 0;
  readonly seenKinds: Record<string, number> = {};
  private sum: Record<string, number> = {};
  private readonly done: Record<string, number> = {};
  private readonly bitten = new Set<number>();
  private readonly cut = new Map<number, { since: number; told: boolean; late: boolean }>();
  private readonly waits = new Map<number, { back: number; row: Play['back'][number] }>();
  private readonly yes: Record<string, unknown>[] = [];
  private readonly hitBy = new Map<number, string>();
  private alertUntil = 0;
  private quietUntil = 0;
  private readonly start: number;
  private readonly heard: { type: string }[] = [];
  private readonly engine: HintEngine;
  private readonly shown: { hintsShown: string[] };
  private ms = 0;

  constructor(readonly game: HeadlessGame, ui: unknown) {
    this.start = game.tick;
    const state = defaultUiState(32);
    if (ui !== null) try { fromSaved(state, ui as never); } catch { /* an old layout of the section: no hints shown yet */ }
    this.shown = state;
    this.engine = new HintEngine(game.registry, state, new AnnouncementLog(strings, game.registry));
    game.world.onEvents((batch) => { for (const e of batch) this.see(e as never); });
    const animals = game.world.scheduler.byId('08') as unknown as { despawn(ctx: unknown, id: number): void };
    const inner = animals.despawn;
    animals.despawn = (ctx, id): void => { this.leaves(id); inner.call(animals, ctx, id); };
  }

  private get day(): number { return Math.round(((this.game.tick - this.start) / TICKS_PER_DAY) * 100) / 100; }
  private species(id: number): { id: string; cavern?: unknown } | undefined { return this.game.registry.table<{ id: string; cavern?: unknown }>('creatures').byIndex(this.game.world.entities.get(id, C.Creature)?.species ?? -1); }
  private at(id: number): number { const p = this.game.world.entities.get(id, C.Position); return p === undefined ? -1 : this.game.map.index(p.x, p.y, p.z); }
  private add(key: string, n = 1): void { this.sum[key] = (this.sum[key] ?? 0) + n; }

  private leaves(id: number): void {
    const { map } = this.game;
    const p = this.game.world.entities.get(id, C.Position);
    const kind = this.species(id)?.id ?? '?';
    if (p === undefined || p.x === 0 || p.y === 0 || p.x === map.w - 1 || p.y === map.h - 1) { this.left[kind] = (this.left[kind] ?? 0) + 1; return; }
    this.vanished[kind] = (this.vanished[kind] ?? 0) + 1;
    const { entities, readers } = this.game.world;
    if (entities.with(C.Labors).some((d) => { const q = entities.get(d, C.Position); return q !== undefined && q.z === p.z && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= 20 && readers.pathing.lineOfSight(this.at(id), this.at(d)); })) { this.seenVanish += 1; this.seenKinds[kind] = (this.seenKinds[kind] ?? 0) + 1; }
  }

  private see(e: Record<string, unknown> & { type: string }): void {
    const { entities } = this.game.world;
    if (e.type === 'JobUnblocked' || e.type === 'JobCompleted' || e.type === 'JobCancelled' || e.type === 'JobBlocked') this.heard.push(e);
    if (e.type === 'JobCompleted') { this.add('jobs'); this.done[String(e['jobType'])] = (this.done[String(e['jobType'])] ?? 0) + 1; }
    else if (e.type === 'JobClaimed') { const w = this.waits.get(Number(e['jobId'])); if (w !== undefined && w.row.taken < 0) { w.row.taken = this.game.tick - w.back; this.waits.delete(Number(e['jobId'])); } }
    else if (e.type === 'HuntKill') this.add('hunted');
    else if (e.type === 'CreatureFled') this.add('fled');
    else if (e.type === 'AnimalSpawned') this.add('came');
    else if (e.type === 'ItemCreated') {
      // What the butcher cuts, not what a caravan brings.
      const at = e['itemType'] === 'raw_meat' ? this.at(Number(e['id'])) : -1;
      const { readers } = this.game.world;
      const buildings = readers.of<{ at(tile: number): number; get(id: number): { typeId: string } | undefined }>('14');
      const shop = at < 0 ? undefined : buildings.get(buildings.at(at));
      if (shop?.typeId === 'butcher') this.add('meat', Number(e['count'] ?? 1));
    } else if (e.type === 'AttackResolved' && e['outcome'] === 'hit') {
      const [hit, by] = [Number(e['defenderId']), Number(e['attackerId'])];
      if (!entities.has(hit, C.Labors)) return;
      this.hitBy.set(hit, this.species(by)?.id ?? '?');
      if (entities.has(by, C.Wild)) { this.add('wildHits'); this.bitten.add(hit); }
    } else if (e.type === 'CreatureDied') {
      const kind = this.game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
      if (kind === 'dwarf' && e['faction'] === 'fortress') { this.deaths.push([this.day, String(e['cause']), this.hitBy.get(Number(e['id'])) ?? '']); this.add('died'); }
    } else if (e.type === 'RaidArrived') this.add('raids');
    else if (e.type === 'MidwinterOffered') this.yes.push({ type: 'AnswerMidwinter', answer: 'yes' });
    else if (e.type === 'InspirationOffered') this.yes.push({ type: 'AnswerInspiration', inspirationId: e['inspirationId'], answer: 'yes' });
    else if (e.type === 'RaidersOffer') this.yes.push({ type: 'AnswerRaiders', partyId: e['partyId'], answer: 'yes' });
  }

  private send(cmd: Record<string, unknown>): void { this.game.world.applyCommand(cmd as never); }

  /** What the player does, every hour. */
  private player(): void {
    const { world, tick } = this.game;
    const { entities } = world;
    for (const c of this.yes.splice(0)) this.send(c);
    const foe = entities.with(C.Hostile).some((id) => {
      const c = entities.get(id, C.Creature);
      return c !== undefined && c.faction.startsWith('hostile') && c.faction !== 'hostile:cavern' && (c.cagedIn ?? 0) === 0 && entities.get(id, C.Body)?.conscious !== false && entities.has(id, C.Position);
    });
    const days = Math.floor((tick - this.start) / TICKS_PER_DAY);
    const drill = days % DRILL_DAYS === 7;
    const { alert } = world.fortress;
    if (alert !== 'hearth' && (drill || (foe && tick >= this.quietUntil))) { this.send({ type: 'SetAlert', level: 'hearth' }); this.alertUntil = tick + ALERT_DAYS * TICKS_PER_DAY; }
    else if (alert !== 'calm' && !drill && (!foe || tick >= this.alertUntil)) { this.send({ type: 'SetAlert', level: 'calm' }); if (foe) this.quietUntil = tick + 2 * TICKS_PER_DAY; }
    if ((tick - this.start) % (7 * TICKS_PER_DAY) < TICKS_PER_HOUR) this.marks();
  }

  /** Twelve trees and twelve shrubs in the open, the nearest to the hearth. */
  private marks(): void {
    const { map, world } = this.game;
    const hearth = world.entities.get(world.readers.of<{ hearth(): number }>('14').hearth(), C.Position) ?? world.entities.get(world.entities.with(C.Labors)[0] ?? 0, C.Position);
    if (hearth === undefined) return;
    const found: Record<'chop' | 'gather', [number, number][]> = { chop: [], gather: [] };
    for (let z = 0; z < map.d; z += 1) for (let y = Math.max(1, hearth.y - 50); y < Math.min(map.h - 1, hearth.y + 50); y += 1) for (let x = Math.max(1, hearth.x - 50); x < Math.min(map.w - 1, hearth.x + 50); x += 1) {
      const t = map.index(x, y, z);
      const kind = map.kindAt(t);
      if (kind !== TileKind.Tree && kind !== TileKind.Shrub) continue;
      if (map.designationAt(t) !== 0) continue;
      found[kind === TileKind.Tree ? 'chop' : 'gather'].push([Math.max(Math.abs(x - hearth.x), Math.abs(y - hearth.y)) + 2 * Math.abs(z - hearth.z), t]);
    }
    for (const kind of ['chop', 'gather'] as const) {
      const tiles = found[kind].sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 12).map(([, t]) => t);
      if (tiles.length > 0) this.send({ type: 'Designate', kind, tiles, priority: 5 });
    }
  }

  /** The hourly look at the work: which has no way to it, for how long, and whether the game says so. */
  private work(): void {
    const { tick } = this.game;
    const board = this.game.world.services.jobs as JobBoard;
    let [open, cutOpen, told, stuck] = [0, 0, 0, 0];
    const seen = new Set<number>();
    for (const id of board.ids) {
      const job = board.jobs.get(id) as Job;
      if (job.state !== 'open' && !(job.state === 'blocked' && job.blockedReason === 'unreachable')) continue;
      if (job.state === 'open') open += 1;
      if (board.typeId(job) === 'hunt') continue;
      const cut = board.openProblem(job) === 'unreachable';
      const was = this.cut.get(id);
      if (cut) {
        seen.add(id);
        const row = was ?? { since: tick, told: false, late: false };
        if (was === undefined) { this.cut.set(id, row); this.cutJobs += 1; this.waits.delete(id); }
        if (job.state === 'blocked') { row.told = true; told += 1; } else cutOpen += 1;
        if (!row.told && !row.late && tick - row.since > TICKS_PER_DAY) { row.late = true; this.untold += 1; }
        if (tick - row.since > TICKS_PER_DAY) stuck += 1;
      } else {
        if (was !== undefined) {
          const row = { type: board.typeId(job), cut: Math.round((tick - was.since) / TICKS_PER_HOUR), open: job.state === 'open' ? 0 : -1, taken: -1 };
          this.back.push(row);
          this.waits.set(id, { back: tick, row });
          this.cut.delete(id);
        }
        const wait = this.waits.get(id);
        if (wait !== undefined && wait.row.open < 0 && job.state === 'open') wait.row.open = tick - wait.back;
      }
    }
    for (const id of [...this.cut.keys()]) if (!board.jobs.has(id)) this.cut.delete(id);
    for (const [id, w] of [...this.waits]) if (!board.jobs.has(id)) { this.waits.delete(id); w.row.taken = -2; }
    this.add('open', open); this.add('cutOpen', cutOpen); this.add('told', told); this.add('stuck', stuck);
  }

  private beasts(): void {
    const { entities, readers } = this.game.world;
    for (const id of entities.with(C.Wild)) {
      if (!entities.alive(id) || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
      this.add(this.species(id)?.cavern !== undefined ? 'cavernBeasts' : 'surfaceBeasts');
    }
    this.add('looks');
    this.add('spirit', readers.of<{ hallSpirit(): number }>('15').hallSpirit());
  }

  run(days: number): void {
    const { game } = this;
    const folk = (): number => game.world.entities.with(C.Labors).filter((id) => game.world.entities.alive(id)).length;
    for (let day = 0; day < days && folk() > 0; day += 1) {
      this.sum = {};
      for (let h = 0; h < TICKS_PER_DAY / TICKS_PER_HOUR; h += 1) {
        this.player();
        const t = process.hrtime.bigint();
        game.step(TICKS_PER_HOUR);
        this.ms += Number(process.hrtime.bigint() - t) / 1e6;
        this.work();
        if (h % 6 === 0) this.beasts();
        const before = this.shown.hintsShown.length;
        this.engine.onEvents([...this.heard.splice(0), { type: 'HourPassed', hour: h }] as never, game.world.readers);
        for (const hint of this.shown.hintsShown.slice(before)) this.hints.push([this.day, hint]);
      }
      const per: Record<string, number> = {};
      const looks = this.sum['looks'] ?? 1;
      for (const [k, v] of Object.entries(this.sum)) per[k] = ['cavernBeasts', 'surfaceBeasts', 'spirit'].includes(k) ? Math.round((v / looks) * 100) / 100 : ['open', 'cutOpen', 'told', 'stuck'].includes(k) ? Math.round((v / 24) * 100) / 100 : v;
      this.rows.push({ day: day + 1, folk: folk(), ...per });
    }
  }

  figures(): Record<string, unknown> {
    return { hash: this.game.hash(), days: this.rows.length, folk: this.rows.at(-1)?.['folk'] ?? 0, msPerTick: Math.round((this.ms / Math.max(1, this.rows.length * TICKS_PER_DAY)) * 1000) / 1000,
      deaths: this.deaths, done: this.done, cutJobs: this.cutJobs, untold: this.untold, back: this.back, hints: this.hints, left: this.left, vanished: this.vanished, seenVanish: this.seenVanish, seenKinds: this.seenKinds, bitten: this.bitten.size, rows: this.rows };
  }
}

async function game(one: string): Promise<void> {
  const [save = '', nudge = '0', days = '112'] = one.split('|');
  const { game: g, ui } = await loadGame(new Uint8Array(readFileSync(save)), { compress: compressor });
  const { world, registry } = g;
  const tiles = world.readers.of<{ hearthHallTiles(): readonly number[] }>('14').hearthHallTiles();
  for (let k = 0; k < Number(nudge); k += 1) world.services.spawn.item(registry.table('items').index('raw_stone'), registry.table('materials').index('granite'), (tiles[k % Math.max(1, tiles.length)] ?? 0) as never, 1, 1);
  const play = new Play(g, ui);
  let failed: string | undefined;
  try { play.run(Number(days)); } catch (e) { failed = String((e as Error).stack).slice(0, 2000); }
  writeFileSync(`${OUT}/${nameOf(one)}.json`, JSON.stringify({ game: one, ...(failed === undefined ? {} : { failed }), ...play.figures() }));
}

/** The folder of a tree: this one, or a commit of the repository fetched beside it with this file put in. */
function tree(id: string): string {
  if (id === 'new') return process.cwd();
  const dir = resolve(`../halls-${id}`);
  if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', id], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
    symlinkSync(resolve('node_modules'), `${dir}/node_modules`);
    copyFileSync(FILE, `${dir}/${FILE}`);
  }
  return dir;
}

describe('the played halls, on', () => {
  it.skipIf(ONE === '')('plays H_ONE', async () => { mkdirSync(OUT, { recursive: true }); await game(ONE); }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of H_GAMES', async () => {
    mkdirSync(OUT, { recursive: true });
    const queue = GAMES.map((name) => ({ name, dir: tree(name.split('|')[3] ?? 'new') }));
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['H_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const { name, dir } = one;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays H_ONE'], { cwd: dir, env: { ...process.env, H_ONE: resolve(name), H_OUT: OUT } });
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

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(ALERT_DAYS).toBeGreaterThan(0); });
});
