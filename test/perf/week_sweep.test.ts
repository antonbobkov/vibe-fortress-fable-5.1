/**
 * The week's sweep (reports/audits/2026-12-27-week-sweep.md). Lives on a probe branch only. `W_GAMES` names the games, comma-separated,
 * `W_AT_ONCE` (4) at once, each in a process of its own:
 *
 *   bot:<seed>:<peril>:<years>:<tree>   the three-year script played on, on the code of `tree` (`new`, or a commit of this repository)
 *   saves:<k>/<n>                       every n-th played save of the branch t-week-sweep-saves: loaded, thirty days, saved, loaded
 *   play:<file>:<days>                  one of them played on for long
 *   prop:<file>:<times>:<seed>          a property test of test/property with so many times its runs, on other seeds
 *   fuzz:<probe>:<seeds>:<days>         a review's by-chance probe (world, things, days, raids, screens)
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections, loadGame, roundTrip } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { compressor } from '@platform/compress';
import { watchInvariants, type Finding } from '../scenarios/invariants';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const GAMES = (process.env['W_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['W_ONE'] ?? '';
const OUT = process.env['W_OUT'] ?? resolve('out');
const SAVES = process.env['W_SAVES'] ?? resolve('../week-saves');
const FILE = 'test/perf/week_sweep.test.ts';
const nameOf = (one: string): string => one.replaceAll(/[:/]/g, '_');

const dayOf = (tick: number): number => Math.round((tick / TICKS_PER_DAY + 1) * 100) / 100;
const yearOf = (tick: number): number => Math.floor((tick - 1) / TICKS_PER_YEAR);

/** Everything counted, by year; read only. */
class Watch {
  readonly deaths: [number, string, string][] = [];
  readonly raids: { day: number; kind: string; size: number; id: number; outcome?: string }[] = [];
  readonly years: Record<string, unknown>[] = [];
  readonly events: Record<string, number[]> = {};
  readonly findings: Finding[] = [];
  readonly oldJobs: Record<string, { n: number; most: number; day: number; why: string; sample: string }> = {};
  readonly stood: Record<string, { n: number; most: number; day: number; who: string }> = {};
  readonly shadows: Record<string, unknown>[] = [];
  /** For 1200 ticks after an ambush is sprung, every 20: where the soldiers and the foes are. */
  readonly sprung: { party: number; tick: number; rows: string[] }[] = [];
  private readonly seenJobs = new Set<number>();
  private readonly at = new Map<number, { tile: string; since: number; told: number }>();
  private readonly hitBy = new Map<number, string>();
  private ms = 0;
  private ticks = 0;
  private over = [0, 0, 0];
  private worst: number[] = [];
  private readonly yes: Record<string, unknown>[] = [];
  private shadow: { readonly done: boolean } | null = null;
  private nextShadow = 0;

  constructor(readonly game: HeadlessGame, private readonly beside: { every: number; ticks: number } | null, private readonly save: boolean) {
    const { world } = game;
    // The clock is the innermost: what stands round it (the invariants, a load run beside) is not counted.
    const inner = world.step;
    world.step = (): void => {
      const t = process.hrtime.bigint();
      inner.call(world);
      const ms = Number(process.hrtime.bigint() - t) / 1e6;
      this.ms += ms;
      this.ticks += 1;
      [25, 50, 100].forEach((over, k) => { if (ms > over) this.over[k] = (this.over[k] ?? 0) + 1; });
      this.worst.push(ms);
    };
    watchInvariants(game, (found) => { for (const f of found) if (!this.findings.some((g) => g.inv === f.inv && g.cls === f.cls)) this.findings.push(f); });
    const outer = world.step;
    world.step = (): void => {
      outer.call(world);
      this.tick();
    };
    world.onEvents((batch) => { for (const e of batch) this.see(e as never); });
    this.nextShadow = game.tick + (beside?.every ?? 0) / 2;
  }

  folk(): number[] {
    const { entities } = this.game.world;
    return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  }

  private species(id: number): string { return this.game.registry.table<{ id: string }>('creatures').byIndex(this.game.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? ''; }

  private see(e: Record<string, unknown> & { type: string }): void {
    const { tick } = this.game;
    const row = (this.events[e.type] ??= []);
    if (e.type !== 'EntitiesMoved') row[yearOf(tick)] = (row[yearOf(tick)] ?? 0) + 1;
    if (e.type === 'AttackResolved' && e['outcome'] === 'hit') {
      if (this.game.world.entities.has(Number(e['defenderId']), C.Labors)) this.hitBy.set(Number(e['defenderId']), this.species(Number(e['attackerId'])));
    } else if (e.type === 'CreatureDied') {
      const kind = this.game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
      if (kind === 'dwarf' && e['faction'] === 'fortress') this.deaths.push([dayOf(tick), String(e['cause']), this.hitBy.get(Number(e['id'])) ?? '']);
    } else if (e.type === 'RaidArrived') this.raids.push({ day: dayOf(tick), kind: String(e['kind']), size: Number(e['size']), id: Number(e['partyId']) });
    else if (e.type === 'RaidEnded') { const r = this.raids.find((x) => x.id === Number(e['partyId']) && x.outcome === undefined); if (r !== undefined) r.outcome = String(e['outcome']); }
    else if (e.type === 'AmbushSprung') this.sprung.push({ party: Number(e['partyId']), tick, rows: [] });
    else if (e.type === 'MidwinterOffered') this.yes.push({ type: 'AnswerMidwinter', answer: 'yes' });
    else if (e.type === 'TravellerOffered') this.yes.push({ type: 'AnswerTraveller', answer: 'yes' });
    else if (e.type === 'GuestCame') this.yes.push({ type: 'AnswerGuest', answer: 'yes' });
    else if (e.type === 'RaidersOffer') this.yes.push({ type: 'AnswerRaiders', partyId: e['partyId'], answer: 'yes' });
    else if (e.type === 'InspirationOffered') this.yes.push({ type: 'AnswerInspiration', inspirationId: e['inspirationId'], answer: 'yes' });
  }

  /** Between two pieces of play: what a player does, and what must not happen inside a tick. */
  async between(): Promise<void> {
    for (const c of this.yes.splice(0)) this.game.world.applyCommand(c as never);
    if (this.beside === null || (this.shadow !== null && !this.shadow.done) || this.game.tick < this.nextShadow) return;
    this.nextShadow = this.game.tick + this.beside.every;
    const path = '../scenarios/save-shadow';
    const { startShadow, describeShadow } = await import(/* @vite-ignore */ path) as typeof import('../scenarios/save-shadow');
    this.shadow = startShadow(this.game, { label: `day ${dayOf(this.game.tick)}`, ticks: this.beside.ticks, objects: false,
      onDone: (r) => { this.shadows.push({ day: dayOf(r.savedAt), ticks: r.ticks, equal: r.divergedAt === null && r.commandMismatch === null, ...(r.divergedAt === null && r.commandMismatch === null ? {} : { how: describeShadow(r).slice(0, 4000) }) }); } });
  }

  private tick(): void {
    const { tick } = this.game;
    if (tick % 100 === 0) this.whoStands();
    const last = this.sprung.at(-1);
    if (last !== undefined && tick % 20 === 0 && tick - last.tick <= 1200) {
      const { entities } = this.game.world;
      const say = (id: number): string => {
        const p = entities.get(id, C.Position);
        const b = entities.get(id, C.Brain);
        return p === undefined || !entities.alive(id) ? '' : `${id}@${p.x},${p.y},${p.z}${entities.get(id, C.Body)?.conscious === false ? 'U' : ''}${entities.get(id, C.Soldier)?.onDuty === true ? '+' : ''}${b === undefined ? '' : `:${b.behavior}/${b.activity}`}`;
      };
      const foes = entities.with(C.Hostile).filter((id) => entities.get(id, C.Creature)?.faction.startsWith('hostile') === true);
      last.rows.push(`${tick - last.tick} ${this.game.world.fortress.alert} S ${entities.with(C.Soldier).map(say).filter((x) => x !== '').join(' ')} F ${foes.map(say).filter((x) => x !== '').join(' ')}`);
    }
    if (tick % TICKS_PER_DAY === 0) this.whatWaits();
  }

  private whoStands(): void {
    const { entities } = this.game.world;
    for (const id of this.folk()) {
      const p = entities.get(id, C.Position);
      const b = entities.get(id, C.Brain);
      if (p === undefined || b === undefined) continue;
      const tile = `${p.x},${p.y},${p.z}`;
      const was = this.at.get(id);
      if (was === undefined || was.tile !== tile) { this.at.set(id, { tile, since: this.game.tick, told: 0 }); continue; }
      const days = Math.floor((this.game.tick - was.since) / TICKS_PER_DAY);
      if (days < 2) continue;
      const kind = `${b.behavior}/${b.activity}`;
      const row = (this.stood[kind] ??= { n: 0, most: 0, day: 0, who: '' });
      if (was.told === 0) row.n += 1;
      was.told = days;
      if (days > row.most) { row.most = days; row.day = dayOf(this.game.tick); row.who = `${id} at ${tile}, body ${JSON.stringify(entities.get(id, C.Body)?.conscious)}, needs ${JSON.stringify(entities.get(id, C.Needs))}`.slice(0, 260); }
    }
  }

  private whatWaits(): void {
    const jobs = this.game.world.readers.of<{ list(): { id: number; state: string; createdTick: number; blockedReason: string | null; target: unknown; data: unknown; priority: number }[]; typeOf(id: number): string | null }>('11');
    for (const j of jobs.list()) {
      const days = Math.floor((this.game.tick - j.createdTick) / TICKS_PER_DAY);
      if (days < 28 || (j.state !== 'open' && j.state !== 'blocked')) continue;
      const kind = `${jobs.typeOf(j.id)}/${j.state}${j.blockedReason === null ? '' : `/${j.blockedReason}`}`;
      const row = (this.oldJobs[kind] ??= { n: 0, most: 0, day: 0, why: '', sample: '' });
      if (!this.seenJobs.has(j.id)) { this.seenJobs.add(j.id); row.n += 1; }
      if (days > row.most) { row.most = days; row.day = dayOf(this.game.tick); row.sample = JSON.stringify({ target: j.target, data: j.data, priority: j.priority }).slice(0, 300); }
    }
  }

  async year(): Promise<void> {
    const { game } = this;
    const { entities } = game.world;
    const kinds: Record<string, number> = {};
    for (const id of entities.allIds()) { const k = entities.kind(id) ?? '?'; kinds[k] = (kinds[k] ?? 0) + 1; }
    let size = {};
    if (this.save) {
      const sections = gameSections(game);
      const blob = await writeSave(gameHeader(game, 'manual'), sections, compressor);
      const systems = Object.fromEntries(game.world.scheduler.inOrder().map((s) => [s.id, JSON.stringify(s.serialize())?.length ?? 0]).filter(([, n]) => Number(n) > 20_000));
      size = { raw: sections.reduce((s, x) => s + x.bytes.byteLength, 0), packed: blob.byteLength, sections: Object.fromEntries(sections.filter((s) => s.bytes.byteLength > 50_000).map((s) => [s.name, s.bytes.byteLength])), systems };
    }
    const sorted = this.worst.sort((a, b) => b - a);
    this.years.push({ year: yearOf(game.tick) + 1, tick: game.tick, pop: this.folk().length, wealth: Math.round(game.world.readers.of<{ wealth(): number }>('13').wealth()), renown: Math.round(game.world.readers.of<{ renown(): number }>('18').renown()),
      ms: Math.round((this.ms / Math.max(1, this.ticks)) * 1000) / 1000, median: sorted[sorted.length >> 1], p99: sorted[Math.floor(sorted.length / 100)], over: this.over, longest: sorted[0], kinds, ...size });
    this.ms = 0; this.ticks = 0; this.over = [0, 0, 0]; this.worst = [];
  }

  figures(): Record<string, unknown> {
    const { deaths, raids, years, events, findings, oldJobs, stood, shadows, sprung } = this;
    return { deaths, raids, years, findings: findings.map((f) => ({ inv: f.inv, cls: f.cls, count: f.count, first: f.firstTick, last: f.lastTick, samples: f.samples.slice(0, 3) })), oldJobs, stood, shadows, sprung, events };
  }
}

/**
 * T-1836: every ambush played four times from one moment: while an ambush lies hidden on the map three loads of the game run beside it,
 * under the same commands of the script, to `FORK_TICKS` after the ambush is sprung: without the held end of a stair, without the front
 * of a tile (T-1630), and without both. The game itself has both. Who died in each.
 */
const FORK_TICKS = 1800;
const flag = globalThis as { NO_STAIR?: boolean; NO_FRONT?: boolean };
interface Side { dead: [number, string, boolean][]; foes: number; held: number; onStair: number; trace: string[] }
const ARMS = [[false, false], [true, false], [false, true], [true, true]] as const;
const ARM_NAMES = ['rule', 'none', 'rule-nocap', 'none-nocap'];
class Forks {
  readonly rows: { sprung: number; party: number; size: number; soldiers: number; sides: Record<string, Side> }[] = [];
  private beside: HeadlessGame[] = [];
  private row: Forks['rows'][number] | null = null;
  private guards = new Set<number>();
  private inTick = false;
  constructor(private readonly a: HeadlessGame) {
    this.set(0);
    const { world } = a;
    const [step, apply, submit] = [world.step, world.applyCommand, world.submit];
    world.applyCommand = (c): ReturnType<typeof apply> => {
      if (this.inTick || this.beside.length === 0) return apply.call(world, c);
      const copies = this.beside.map(() => structuredClone(c));
      const r = apply.call(world, c);
      this.beside.forEach((b, k) => b.world.applyCommand(copies[k]!));
      return r;
    };
    world.submit = (c): void => { const copies = this.beside.map(() => structuredClone(c)); submit.call(world, c); this.beside.forEach((b, k) => { b.world.submit(copies[k]!); }); };
    world.step = (): void => {
      this.inTick = true;
      try { step.call(world); } finally { this.inTick = false; }
      if (this.beside.length === 0) return;
      this.beside.forEach((b, k) => { this.set(k + 1); try { b.world.step(); } finally { this.set(0); } });
      const { row } = this;
      if (row === null) return;
      [this.a, ...this.beside].forEach((g, k) => { this.look(g, row, row.sides[ARM_NAMES[k]!]!); });
      if (a.tick - row.sprung >= FORK_TICKS) { this.beside = []; this.row = null; }
    };
    world.onEvents((batch) => { for (const e of batch) this.see(a, 0, e as never); });
  }

  private set(k: number): void { const arm = ARMS[k]!; flag.NO_STAIR = arm[0]; flag.NO_FRONT = arm[1]; }

  private see(g: HeadlessGame, k: number, e: Record<string, unknown> & { type: string }): void {
    const { entities } = g.world;
    if (k === 0 && e.type === 'AmbushSprung' && this.beside.length > 0 && this.row === null) {
      const none = (): Side => ({ dead: [], foes: 0, held: 0, onStair: 0, trace: [] });
      this.guards = new Set(entities.with(C.Soldier));
      this.row = { sprung: g.tick, party: Number(e['partyId']), size: entities.get(Number(e['partyId']) as never, C.Party)?.members.length ?? 0, soldiers: this.guards.size, sides: Object.fromEntries(ARM_NAMES.map((n) => [n, none()])) };
      this.rows.push(this.row);
    }
    if (e.type !== 'CreatureDied' || this.row === null) return;
    const side = this.row.sides[ARM_NAMES[k]!]!;
    const kind = g.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
    if (kind === 'dwarf' && e['faction'] === 'fortress') side.dead.push([g.tick - this.row.sprung, String(e['cause']), this.guards.has(Number(e['id']))]);
    else if (String(e['faction']).startsWith('hostile')) side.foes += 1;
  }

  private look(g: HeadlessGame, row: Forks['rows'][number], side: Side): void {
    const { entities } = g.world;
    if (entities.with(C.Squad).some((id) => { const s = entities.get(id, C.Squad)?.stairEnd; return s !== undefined && g.tick - s.seen <= 1 && s.closed !== true; })) side.held += 1;
    if ((g.tick - row.sprung) % 20 === 0) {
      const at = (id: number): string => { const p = entities.get(id as never, C.Position); return p === undefined ? '-' : `${p.x},${p.y},${p.z}${entities.get(id as never, C.Body)?.conscious === false ? 'U' : ''}`; };
      const ends = entities.with(C.Squad).map((id) => entities.get(id, C.Squad)?.stairEnd).filter((e) => e !== undefined).map((e) => `${JSON.stringify(g.map.unpack(e.tile))} since ${e.since - row.sprung}${e.closed === true ? ' closed' : ''}`);
      const kills = entities.with(C.Squad).map((id) => entities.get(id, C.Squad)?.orders[0]?.kind ?? 'none');
      side.trace.push(`${g.tick - row.sprung} S ${entities.with(C.Soldier).map((id) => `${at(id)}${entities.get(id, C.Soldier)?.onDuty === true ? '' : 'off'}`).join(' ')} F ${(entities.get(row.party as never, C.Party)?.members ?? []).map(at).join(' ')} E ${ends.join(';')} ${kills.join()}`);
    }
    const foes = new Set(entities.with(C.Hostile).flatMap((id) => { const p = entities.get(id, C.Position); return p === undefined || entities.get(id, C.Hostile)?.stealthed === true ? [] : [g.map.index(p.x, p.y, p.z)]; }));
    if (entities.with(C.Soldier).some((id) => { const p = entities.get(id, C.Position); if (p === undefined) return false; const t = g.map.index(p.x, p.y, p.z); return g.map.kindAt(t) >= 5 && g.map.kindAt(t) <= 6 && foes.has(t); })) side.onStair += 1;
  }

  /** Between two pieces of play: fresh loads while an ambush lies hidden and none is being followed. */
  between(): void {
    if (this.row !== null) return;
    const { entities } = this.a.world;
    const hidden = entities.with(C.Party).some((id) => { const p = entities.get(id, C.Party); return p?.purpose === 'ambush' && p.ambushSprung !== true && p.members.length > 0; });
    this.beside = hidden ? [1, 2, 3].map((k) => {
      const { game } = roundTrip(this.a);
      game.world.onEvents((batch) => { if (this.beside.includes(game)) for (const e of batch) this.see(game, k, e as never); });
      return game;
    }) : [];
  }
}

async function bot(seed: string, peril: number, years: number, isNew: boolean): Promise<Record<string, unknown>> {
  const w = threeYearsWorld(seed, peril);
  const watch = new Watch(w.game, isNew && process.env['W_BESIDE'] !== '0' ? { every: 41 * TICKS_PER_DAY, ticks: 1500 } : null, true);
  const forks = isNew && process.env['W_STAIR'] !== undefined ? new Forks(w.game) : null;
  const state = setupThreeYearsFortress(w);
  let failed: string | undefined;
  try {
    for (let y = 1; y <= years; y += 1) {
      while (w.tick < y * TICKS_PER_YEAR && watch.folk().length > 0) {
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, y * TICKS_PER_YEAR - w.tick));
        await watch.between();
        forks?.between();
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      await watch.year();
      if (watch.folk().length === 0) break;
    }
  } catch (e) { failed = `${dayOf(w.tick)}: ${String((e as Error).stack).slice(0, 1500)}`; }
  return { peril, end: w.tick, hash: w.game.hash(), ...(failed === undefined ? {} : { failed }), ...watch.figures(), forks: forks?.rows ?? [] };
}

async function playSave(file: string, days: number, long: boolean): Promise<Record<string, unknown>> {
  const row: Record<string, unknown> = { file };
  const t0 = Date.now();
  try {
    const blob = new Uint8Array(readFileSync(`${SAVES}/${file}`));
    const loaded = await loadGame(blob, { compress: compressor });
    const { game } = loaded;
    const withMap = loaded.worldMap === undefined || loaded.worldMap === null ? {} : { worldMap: loaded.worldMap };
    row['from'] = dayOf(game.tick);
    const watch = new Watch(game, { every: (long ? 41 : 25) * TICKS_PER_DAY, ticks: 1500 }, long);
    row['pop'] = [watch.folk().length];
    const end = game.tick + days * TICKS_PER_DAY;
    while (game.tick < end && watch.folk().length > 0) {
      game.step(Math.min(100, end - game.tick));
      await watch.between();
      if (long && game.tick % TICKS_PER_YEAR < 100) await watch.year();
    }
    (row['pop'] as number[]).push(watch.folk().length);
    row['to'] = dayOf(game.tick);
    const again = await writeSave(gameHeader(game, 'manual'), gameSections(game, withMap as never), compressor);
    row['size'] = [blob.byteLength, again.byteLength];
    const twin = (await loadGame(again, { compress: compressor })).game;
    row['same'] = twin.hash() === game.hash();
    twin.step(300);
    const own = roundTrip(game, withMap as never).game;
    own.step(300);
    game.step(300);
    row['sameLater'] = twin.hash() === game.hash() && own.hash() === game.hash();
    await watch.year();
    Object.assign(row, watch.figures());
  } catch (e) { row['failed'] = String((e as Error).stack).slice(0, 1500); }
  row['wall'] = Date.now() - t0;
  return row;
}

async function game(one: string): Promise<void> {
  const [kind = '', a = '', b = '', c = '', d = 'new'] = one.split(':');
  const file = `${OUT}/${nameOf(one)}.json`;
  if (kind === 'bot') writeFileSync(file, JSON.stringify({ game: one, ...(await bot(a, Number(b), Number(c), d === 'new')) }));
  else if (kind === 'play') writeFileSync(file, JSON.stringify({ game: one, ...(await playSave(a, Number(b), true)) }));
  else {
    const [k, n] = a.split('/').map(Number) as [number, number];
    const files = readdirSync(SAVES, { recursive: true }).map(String).filter((f) => f.endsWith('.deepholm')).sort().filter((_, i) => i % n === k);
    for (const f of files) appendFileSync(`${OUT}/${nameOf(one)}.jsonl`, `${JSON.stringify(await playSave(f, Number(process.env['W_DAYS'] ?? 30), false))}\n`);
  }
}

function callOf(name: string): [string[], Record<string, string>] {
  const [kind = '', a = '', b = '', c = ''] = name.split(':');
  if (kind === 'prop') return [[`test/property/${a}.test.ts`, '--testTimeout=18000000'], { PX: b, PS: c }];
  if (kind === 'fuzz') {
    const word = a === 'world' ? 'WIDER' : a.toUpperCase();
    return [['-c', 'vitest.perf.config.ts', `test/perf/t_review_${a}_probe.test.ts`, '--testTimeout=18000000'], { [`${word}_SEEDS`]: b, [a === 'screens' ? 'SCREENS_STEPS' : `${word}_DAYS`]: c, OUT: `out/raids-${b}.jsonl` }];
  }
  return [['-c', 'vitest.perf.config.ts', FILE, '-t', 'plays W_ONE'], {}];
}

/** The folder of a tree: this one, or a commit of the repository fetched beside it with this file put in. */
function tree(id: string): string {
  if (id === 'new') return process.cwd();
  const dir = resolve(`../week-${id}`);
  if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', id], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
    symlinkSync(resolve('node_modules'), `${dir}/node_modules`);
    copyFileSync(FILE, `${dir}/${FILE}`);
  }
  return dir;
}

describe('the week sweep', () => {
  it.skipIf(ONE === '')('plays W_ONE', async () => { mkdirSync(OUT, { recursive: true }); await game(ONE); }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of W_GAMES', async () => {
    mkdirSync(OUT, { recursive: true });
    if (GAMES.some((g) => /^(saves|play):/.test(g)) && !existsSync(SAVES)) {
      execFileSync('git', ['fetch', '--depth', '1', 'origin', 't-week-sweep-saves'], { stdio: 'inherit' });
      execFileSync('git', ['worktree', 'add', '--detach', SAVES, 'FETCH_HEAD'], { stdio: 'inherit' });
    }
    const queue = GAMES.map((name) => ({ name, dir: tree(name.startsWith('bot') ? name.split(':')[4] ?? 'new' : 'new') }));
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['W_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const { name, dir } = one;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
          const [args, more] = callOf(name);
          const child = spawn('npx', ['vitest', 'run', ...args], { cwd: dir, env: { ...process.env, W_ONE: name, W_OUT: OUT, W_SAVES: SAVES, ...more } });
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

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(DAYS_PER_YEAR).toBe(112); });
});
