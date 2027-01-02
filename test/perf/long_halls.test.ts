/**
 * The long halls: the three-year script played on for years, on this code or an older commit's, with everything counted by year.
 * The base of 2026-12-29 and how to pair a change with it: `docs/process/testing-strategy.md` § The long halls. `W_GAMES` names
 * the games, comma-separated; `W_AT_ONCE` (4) at once, each in a process of its own:
 *
 *   bot:<seed>:<peril>:<years>:<tree>   on the code of `tree`: `new` (this one), or the full id of a pushed commit
 *   ...:<day>-<n>                       the same, but `n` rolls of 16 and 18 are thrown away on that day: another path from there by chance alone
 *
 * `W_NEEDS=1`: who goes without food or drink, and why (`need-watch.ts`).
 * `W_BESIDE=1`: every 41 days the game is saved, loaded and played beside itself for 1,500 ticks, which must come out the same.
 * `W_FIGHTS=1`: `fights` in the file says of each of the hall's dead what he had in hand, where and against whom, who had which
 * weapon when, when a squad gathered, and a figure of the hall every 100 ticks, by which two arms are seen to part.
 * `W_BODIES=1`: `bodies` in the file says of each foe's or beast's body how long it lay within five tiles of a door, or under a roof
 * above the caverns, on no stockpile, and when it rotted there; `air` by year the tiles of miasma and the dwarves who stood in it.
 * `W_PILE=1`: each hall is given a stockpile for bodies, eight tiles by five in the open, at least ten from any door, from day 20 on: the
 * script's own one that takes them is always full, so that no body is ever hauled.
 * `W_SCRIPT=1`: a commit plays today's script (`test/scenarios` of this tree is laid over its own), so that two trees differ in the game alone.
 * `W_STATES=<start of a tree's id>`: the halls of that tree keep a save at every raid, siege and ambush, to fight it again (`fight-states.ts`).
 * A hall cut off by its job's time leaves `out/bot_*.part.json`, its whole years; play that pair again, or both sides lose their largest halls.
 * Each writes `out/bot_*.json`; `node scripts/halls-compare.mjs <folder> <tree> <folder> <tree>` sets two trees side by side.
 */
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, cpSync, createWriteStream, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C, ItemFlag } from '@core/components';
import { TileFlag } from '@core/map3d';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { compressor } from '@platform/compress';
import { cavernAt } from '@systems/terrain';
import { watchInvariants, type Finding } from '../scenarios/invariants';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { keepFights } from './fight-states';
import { watchNeeds } from './need-watch';

const GAMES = (process.env['W_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['W_ONE'] ?? '';
const OUT = process.env['W_OUT'] ?? resolve('out');
const FILE = 'test/perf/long_halls.test.ts';
const WATCHES = ['test/perf/need-watch.ts', 'test/perf/fight-states.ts'];
const nameOf = (one: string): string => one.replaceAll(/[:/]/g, '_');

const dayOf = (tick: number): number => Math.round((tick / TICKS_PER_DAY + 1) * 100) / 100;
const yearOf = (tick: number): number => Math.floor((tick - 1) / TICKS_PER_YEAR);

/** Everything counted, by year; read only. */
class Watch {
  /** Day, cause, the last to hit, whether a soldier. */
  readonly deaths: [number, string, string, boolean][] = [];
  readonly raids: { day: number; kind: string; size: number; id: number; outcome?: string; way?: unknown }[] = [];
  readonly years: Record<string, unknown>[] = [];
  readonly events: Record<string, number[]> = {};
  readonly findings: Finding[] = [];
  readonly oldJobs: Record<string, { n: number; most: number; day: number; why: string; sample: string }> = {};
  readonly stood: Record<string, { n: number; most: number; day: number; who: string }> = {};
  readonly shadows: Record<string, unknown>[] = [];
  /** The days an ambush was sprung on. */
  readonly sprung: number[] = [];
  /** By year: samples every 250 ticks over the grown dwarves (`folk`, at each activity, in pain, in pain with no wound, the pain and the moods summed). */
  readonly folkYears: Record<string, number>[] = [];
  /** By year: what was made, by item type and quality, and what was given and taken in trade. */
  readonly madeYears: Record<string, number[]>[] = [];
  readonly tradeYears: { given: number; taken: number; trades: number }[] = [];
  /** By year: the jobs done, by kind. */
  readonly jobsYears: Record<string, number>[] = [];
  /** By tens of dwarves in the hall: ticks, and the milliseconds they took. */
  readonly pace: Record<number, [ticks: number, ms: number]> = {};
  private head = 0;
  private readonly soldiers = new Map<number, number>();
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
      if (this.ticks % 250 === 1) this.head = Math.floor(this.folk().length / 10) * 10;
      const pace = (this.pace[this.head] ??= [0, 0]);
      pace[0] += 1;
      pace[1] += ms;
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
      if (kind === 'dwarf' && e['faction'] === 'fortress') this.deaths.push([dayOf(tick), String(e['cause']), this.hitBy.get(Number(e['id'])) ?? '', tick - (this.soldiers.get(Number(e['id'])) ?? -100) <= 20]);
    } else if (e.type === 'RaidArrived') this.raids.push({ day: dayOf(tick), kind: String(e['kind']), size: Number(e['size']), id: Number(e['partyId']), way: this.wayIn() });
    else if (e.type === 'RaidEnded') { const r = this.raids.find((x) => x.id === Number(e['partyId']) && x.outcome === undefined); if (r !== undefined) r.outcome = String(e['outcome']); }
    else if (e.type === 'AmbushSprung') this.sprung.push(dayOf(tick));
    else if (e.type === 'ItemCrafted') {
      const item = this.game.world.entities.get(Number(e['itemId']), C.Item);
      const type = item === undefined ? '?' : this.game.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '?';
      const made = ((this.madeYears[yearOf(tick)] ??= {})[type] ??= [0, 0, 0, 0, 0, 0]);
      made[Number(e['quality'])] = (made[Number(e['quality'])] ?? 0) + 1;
    } else if (e.type === 'JobCompleted') {
      const done = (this.jobsYears[yearOf(tick)] ??= {});
      const kind = String(e['jobType']);
      done[kind] = (done[kind] ?? 0) + 1;
    } else if (e.type === 'TradeCompleted') {
      const sum = (this.tradeYears[yearOf(tick)] ??= { given: 0, taken: 0, trades: 0 });
      sum.given += Number(e['givenValue']); sum.taken += Number(e['receivedValue']); sum.trades += 1;
    }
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
    if (tick % 20 === 0) for (const id of this.game.world.entities.with(C.Soldier)) this.soldiers.set(id, tick);
    if (tick % 250 === 0) this.sample();
    if (tick % TICKS_PER_DAY === 0) this.whatWaits();
  }

  /** Where a raid would find the hall open with its alert doors shut (18 § The hall lies open), as the game says it; null for a hall that is shut. */
  private wayIn(): unknown {
    const threats = this.game.world.readers.of<{ hallWay?(): { open: { tile: number; doorId: number } } | 'shut' | null }>('18');
    const way = threats.hallWay?.() ?? null;
    if (way === null || way === 'shut') return null;
    const { x, y, z } = this.game.map.unpack(way.open.tile);
    return { at: [x, y, z], door: way.open.doorId };
  }

  private sample(): void {
    const { entities, readers } = this.game.world;
    const moods = readers.of<{ mood(id: number): number }>('15');
    const sum = (this.folkYears[yearOf(this.game.tick)] ??= {});
    const add = (key: string, n = 1): void => { sum[key] = (sum[key] ?? 0) + n; };
    for (const id of readers.of<{ adults(): number[] }>('10').adults()) {
      if (entities.get(id, C.Creature)?.faction !== 'fortress') continue;
      const body = entities.get(id, C.Body);
      const pain = body?.pain ?? 0;
      add('folk');
      const brain = entities.get(id, C.Brain);
      add(`at ${brain?.behavior ?? '?'}`);
      if (brain?.behavior === 'work') add(`doing ${brain.activity}`);
      add('mood', moods.mood(id));
      add('pain', pain);
      const needs = entities.get(id, C.Needs);
      if ((needs?.hunger ?? 0) >= 85) add('hungry');
      if ((needs?.thirst ?? 0) >= 85) add('thirsty');
      if (pain > 0) add('in pain');
      if (pain >= 20) add('in much pain');
      if (pain > 0 && body?.parts.every((p) => p.wounds.length === 0) === true) add('in pain, no wound');
    }
  }

  /** What the wealth is made of: by item type what was made here and what came from elsewhere, by quality, and the buildings' share. */
  private worth(): Record<string, unknown> {
    const { entities, readers } = this.game.world;
    const items = readers.of<{ value(id: number): number; wealth(): number }>('13');
    const core = (this.game.world.scheduler.byId('13') as unknown as { core: { counted(it: unknown): boolean } }).core;
    const types: Record<string, [number, number]> = {};
    const quality = [0, 0, 0, 0, 0, 0];
    let all = 0;
    for (const id of entities.with(C.Item)) {
      const it = entities.get(id, C.Item);
      if (it === undefined || !core.counted(it)) continue;
      const value = items.value(id);
      const row = (types[this.game.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '?'] ??= [0, 0]);
      row[it.crafterId === 0 ? 1 : 0] += value;
      quality[it.quality] = (quality[it.quality] ?? 0) + value;
      all += value;
    }
    return { types, quality, buildings: Math.round(items.wealth() - all) };
  }

  /** What the hall has in store, by item type in units; and what lies about on no stockpile, stone apart from the rest, in things. */
  private store(): Record<string, unknown> {
    const { entities } = this.game.world;
    const { core, stockpiles } = this.game.world.scheduler.byId('13') as unknown as { core: { counted(it: unknown): boolean; tileOf(id: number): number }; stockpiles: { stockpileAt(t: number): number } };
    const stock: Record<string, number> = {};
    const loose = { stone: 0, other: 0 };
    const lying: Record<string, number> = {};
    for (const id of entities.with(C.Item)) {
      const it = entities.get(id, C.Item);
      if (it === undefined || !core.counted(it)) continue;
      const type = this.game.registry.table<{ id: string }>('items').byIndex(it.type)?.id ?? '?';
      stock[type] = (stock[type] ?? 0) + it.count;
      if (it.containerId !== 0 || it.carriedBy !== 0 || (it.flags & (ItemFlag.Installed | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Forbidden)) !== 0) continue;
      const tile = core.tileOf(id);
      if (tile < 0 || stockpiles.stockpileAt(tile) !== 0) continue;
      loose[type === 'raw_stone' ? 'stone' : 'other'] += 1;
      lying[type] = (lying[type] ?? 0) + 1;
    }
    return { stock, loose, lying };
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
      worth: this.worth(), ...this.store(),
      ms: Math.round((this.ms / Math.max(1, this.ticks)) * 1000) / 1000, median: sorted[sorted.length >> 1], p99: sorted[Math.floor(sorted.length / 100)], over: this.over, longest: sorted[0], kinds, ...size });
    this.ms = 0; this.ticks = 0; this.over = [0, 0, 0]; this.worst = [];
  }

  figures(): Record<string, unknown> {
    const { deaths, raids, years, events, findings, oldJobs, stood, shadows, sprung, folkYears, madeYears, tradeYears, jobsYears, pace } = this;
    return { deaths, raids, years, findings: findings.map((f) => ({ inv: f.inv, cls: f.cls, count: f.count, first: f.firstTick, last: f.lastTick, samples: f.samples.slice(0, 3) })), oldJobs, stood, shadows, sprung, folkYears, madeYears, tradeYears, jobsYears, pace, events };
  }
}

type Gather = { targetId: number; since: number; tile: number; closed?: true };

/** `W_FIGHTS`: the fights from close by; read only, and on older trees too. */
class Fights {
  /** Of each of the hall's dead: how he stood when a foe last hit him. */
  readonly fallen: Record<string, unknown>[] = [];
  /** Who of a squad had which weapon, a line for each change, looked at every 100 ticks. */
  readonly arms: [day: number, squad: string, members: string][] = [];
  readonly gathers: { squad: string; prey: string; from: number; to?: number; closed?: true; near?: string[]; hit?: number }[] = [];
  /** A figure of where the dwarves are and what they hold, every 100 ticks. */
  readonly digest: number[] = [];
  /** By squad and weapon in hand: blows and shots struck, those that hit, and those taken, of raiders and of the caverns. */
  readonly blows: Record<string, number> = {};
  private readonly last = new Map<number, Record<string, unknown>>();
  private readonly struck = new Map<number, number>();
  private readonly told = new Map<string, string>();
  private readonly open = new Map<number, Fights['gathers'][number]>();

  constructor(private readonly game: HeadlessGame) {
    const { world } = game;
    world.onEvents((batch) => { for (const e of batch) this.see(e as never); });
    const step = world.step;
    world.step = (): void => { step.call(world); this.tick(); };
  }

  private row(table: string, index: number): string { return this.game.registry.table<{ id: string }>(table).byIndex(index)?.id ?? '?'; }
  private species(id: number): string { return this.row('creatures', this.game.world.entities.get(id, C.Creature)?.species ?? -1); }

  private weapon(id: number): string {
    const { entities } = this.game.world;
    const item = entities.get(entities.get(id, C.Equipment)?.weapon ?? 0, C.Item);
    return item === undefined ? 'none' : this.row('items', item.type);
  }

  /** What a foe came with: the purpose of its party, else its role. */
  private kind(id: number): string {
    const { entities } = this.game.world;
    const hostile = entities.get(id, C.Hostile);
    return entities.get(hostile?.partyId ?? 0, C.Party)?.purpose ?? hostile?.role ?? 'wild';
  }

  private squadOf(id: number) { return this.game.world.entities.get(this.game.world.entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad); }
  private gather(squad: unknown): Gather | undefined { return (squad as { gather?: Gather } | undefined)?.gather; }

  private see(e: Record<string, unknown> & { type: string }): void {
    const { tick, map, world: { entities } } = this.game;
    if (e.type === 'AttackResolved') {
      const [by, at] = [Number(e['attackerId']), Number(e['defenderId'])];
      const ours = (id: number): boolean => entities.has(id, C.Labors) && entities.get(id, C.Creature)?.faction === 'fortress';
      if (ours(by) === ours(at)) return;
      const [us, foe] = ours(by) ? [by, at] : [at, by];
      const squad = this.squadOf(us);
      const add = (what: string): void => { const key = `${squad?.name ?? '-'}|${this.weapon(us)}|${this.kind(foe)}|${what}`; this.blows[key] = (this.blows[key] ?? 0) + 1; };
      add(us === by ? 'struck' : 'met');
      if (us === by) this.struck.set(us, tick);
      if (e['outcome'] !== 'hit') return;
      add(us === by ? 'hit' : 'taken');
      if (us === by) return;
      for (const g of this.open.values()) g.hit = (g.hit ?? 0) + 1;
      const p = entities.get(us, C.Position);
      const q = entities.get(foe, C.Position);
      const brain = entities.get(us, C.Brain);
      const gather = this.gather(squad);
      const order = squad?.orders[0];
      this.last.set(us, { hitDay: dayOf(tick), squad: squad?.name ?? '', shoots: squad?.equipment.ranged === true, duty: entities.get(us, C.Soldier)?.onDuty === true, weapon: this.weapon(us),
        fought: tick - (this.struck.get(us) ?? -TICKS_PER_DAY) < TICKS_PER_DAY, at: p === undefined ? null : [p.x, p.y, p.z], out: p !== undefined && map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor),
        doing: `${brain?.behavior ?? '?'}/${brain?.activity ?? '?'}`, foe: this.species(foe), kind: this.kind(foe), far: p === undefined || q === undefined ? -1 : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)),
        order: order === undefined ? '' : order.kind === 'kill' ? `kill ${this.species(order.targetId)}` : order.kind, gather: gather === undefined ? '' : gather.closed === true ? 'gone in' : 'gathers' });
    } else if (e.type === 'CreatureDied' && this.row('creatures', Number(e['species'])) === 'dwarf' && e['faction'] === 'fortress') {
      this.fallen.push({ day: dayOf(tick), id: Number(e['id']), cause: String(e['cause']), ...this.last.get(Number(e['id'])) });
    }
  }

  private tick(): void {
    const { tick, world: { entities } } = this.game;
    for (const squadId of entities.with(C.Squad)) {
      const squad = entities.get(squadId, C.Squad);
      const gather = this.gather(squad);
      let row = this.open.get(squadId);
      const on = gather !== undefined && gather.closed !== true;
      if (squad !== undefined && row === undefined && (on || (gather?.closed === true && gather.since === tick))) {
        row = { squad: squad.name, prey: this.species(gather!.targetId), from: dayOf(tick) };
        this.gathers.push(row);
        this.open.set(squadId, row);
      }
      if (row === undefined) continue;
      if (tick % 10 === 0) row.near = [...new Set([...(row.near ?? []), ...entities.with(C.Party).map((id) => entities.get(id, C.Party)?.purpose ?? '')])].filter((k) => k !== '' && k !== 'caravan');
      if (on) continue;
      row.to = dayOf(tick);
      if (gather?.closed === true) row.closed = true;
      this.open.delete(squadId);
    }
    if (tick % 100 !== 0) return;
    let sum = 17;
    for (const id of entities.with(C.Labors)) {
      const p = entities.get(id, C.Position);
      for (const n of [id, p?.x ?? 0, p?.y ?? 0, p?.z ?? 0, entities.get(id, C.Equipment)?.weapon ?? 0]) sum = (Math.imul(sum, 31) + n) | 0;
    }
    this.digest.push(sum);
    for (const squadId of entities.with(C.Squad)) {
      const squad = entities.get(squadId, C.Squad);
      if (squad === undefined) continue;
      const line = squad.members.map((id) => `${id}:${this.weapon(id)}`).join(' ');
      if (this.told.get(squad.name) === line) continue;
      this.told.set(squad.name, line);
      this.arms.push([dayOf(tick), squad.name, line]);
    }
  }

  figures(): Record<string, unknown> { const { fallen, arms, gathers, digest, blows } = this; return { fallen, arms, gathers, digest, blows }; }
}

/** `W_BODIES`: the bodies of foes and beasts that lie about; read only. */
class Bodies {
  /** By body: what it was, the day it fell, tiles to the nearest door on its level (99: none), under a roof, and the days it lay near a door or inside, in all and rotting; `end`: where it was last seen. */
  readonly bodies = new Map<number, { what: string; day: number; door: number; roof: boolean; near: number; rotNear: number; far: number; end: string; endDay: number }>();
  readonly air: Record<string, number>[] = [];

  constructor(private readonly game: HeadlessGame) {
    const { world } = game;
    const step = world.step;
    world.step = (): void => { step.call(world); if (game.tick % 100 === 0) this.look(); };
  }

  private look(): void {
    const { tick, map, registry, world: { entities, readers, scheduler } } = this.game;
    const buildings = readers.of<{ byType(type: string): number[]; get(id: number): { state: string; footprint?: number[]; origin: number } | undefined }>('14');
    const doors = buildings.byType('door').map((id) => buildings.get(id)).filter((b) => b?.state === 'built').map((b) => map.unpack(b!.origin));
    const items = scheduler.byId('13') as unknown as { core: { tileOf(id: number): number }; stockpiles: { stockpileAt(t: number): number }; rotRef: { miasma: ReadonlyMap<number, number> } | null };
    const toDoor = (t: number): number => { const at = map.unpack(t); return doors.reduce((n, d) => (d.z === at.z ? Math.min(n, Math.max(Math.abs(d.x - at.x), Math.abs(d.y - at.y))) : n), 99); };
    const sum = (this.air[yearOf(tick)] ??= {});
    const add = (key: string, n: number): void => { sum[key] = (sum[key] ?? 0) + n; };
    const bad = items.rotRef?.miasma ?? new Map<number, number>();
    add('looks', 1);
    add('tiles', bad.size);
    for (const t of bad.keys()) if (toDoor(t) <= 5) add('tiles near a door', 1);
    for (const id of entities.with(C.Labors)) {
      const p = entities.get(id, C.Position);
      if (p === undefined || entities.get(id, C.Creature)?.faction !== 'fortress') continue;
      add('dwarves', 1);
      if (bad.has(map.index(p.x, p.y, p.z))) add('dwarves in it', 1);
    }
    for (const id of entities.with(C.Corpse)) {
      const corpse = entities.get(id, C.Corpse);
      const it = entities.get(id, C.Item);
      if (corpse === undefined || it === undefined || corpse.dwarfName !== null) continue;
      const row = this.bodies.get(id);
      const t = items.core.tileOf(id);
      const pile = t >= 0 && items.stockpiles.stockpileAt(t) !== 0;
      const roof = t >= 0 && !map.hasFlag(t, TileFlag.Outdoor);
      const end = registry.table<{ id: string }>('items').byIndex(it.type)?.id !== 'corpse' ? 'bones' : it.carriedBy !== 0 ? 'carried' : it.containerId !== 0 ? 'held' : pile ? `pile, ${roof ? 'inside' : 'outside'}` : 'lies';
      if (row !== undefined && row.end === 'bones') continue;
      const door = t < 0 ? 99 : toDoor(t);
      const now = row ?? { what: registry.table<{ id: string }>('creatures').byIndex(corpse.species)?.id ?? '?', day: dayOf(corpse.diedTick), door, roof, near: 0, rotNear: 0, far: 0, end, endDay: 0 };
      if (end === 'lies') {
        const near = door <= 5 || (roof && cavernAt(map.unpack(t).z) === 0);
        if (near) { now.near += 1 / 12; add('bodies near', 1); } else now.far += 1 / 12;
        if (near && it.rotStage === 2) { now.rotNear += 1 / 12; add('rotting near', 1); }
      }
      now.end = end;
      now.endDay = dayOf(tick);
      this.bodies.set(id, now);
    }
  }

  figures(): Record<string, unknown> {
    const r = (n: number): number => Math.round(n * 10) / 10;
    return { bodies: Array.from(this.bodies.values(), (b) => ({ ...b, near: r(b.near), rotNear: r(b.rotNear), far: r(b.far) })), air: this.air };
  }
}

/** `W_PILE`: a stockpile for bodies in the open, the nearest place to the hearth that is free and far from every door; whether it was made. */
function bodyPile(game: HeadlessGame): boolean {
  const { map, world } = game;
  const { readers } = world;
  const buildings = readers.of<{ byType(type: string): number[]; get(id: number): { state: string; origin: number } | undefined; at(t: number): number; zoneAt(t: number): number; hearth(): number }>('14');
  const hearth = buildings.get(buildings.hearth());
  const folk = world.entities.with(C.Labors).map((id) => world.entities.get(id, C.Position)).find((p) => p !== undefined);
  if (hearth === undefined || folk === undefined) return false;
  const home = map.unpack(hearth.origin);
  const area = readers.pathing.labelOf(map.index(folk.x, folk.y, folk.z), 'walker');
  const doors = buildings.byType('door').map((id) => map.unpack(buildings.get(id)!.origin));
  let best: { tiles: number[]; far: number } | null = null;
  for (let z = 0; z < map.d; z += 1) for (let y = 2; y < map.h - 7; y += 1) for (let x = 2; x < map.w - 10; x += 1) {
    const far = Math.max(Math.abs(x + 4 - home.x), Math.abs(y + 2 - home.y)) + Math.abs(z - home.z) * 2;
    if (best !== null && far >= best.far) continue;
    if (!map.hasFlag(map.index(x, y, z), TileFlag.Outdoor)) continue;
    if (doors.some((d) => d.z === z && Math.max(Math.abs(d.x - x - 4), Math.abs(d.y - y - 2)) < 14)) continue;
    const tiles = Array.from({ length: 40 }, (_, k) => map.index(x + (k % 8), y + Math.floor(k / 8), z));
    if (tiles.every((t) => map.hasFlag(t, TileFlag.Outdoor) && readers.pathing.labelOf(t, 'walker') === area && buildings.at(t) === 0 && buildings.zoneAt(t) === 0)) best = { tiles, far };
  }
  if (best === null || !world.applyCommand({ type: 'CreateZone', zoneType: 'stockpile', tiles: best.tiles } as never).ok) return false;
  const zone = buildings.zoneAt(best.tiles[0]!);
  return world.applyCommand({ type: 'SetStockpileFilter', zoneId: zone, filter: 'corpses' } as never).ok;
}

async function bot(seed: string, peril: number, years: number, tree: string, chance = ''): Promise<Record<string, unknown>> {
  const w = threeYearsWorld(seed, peril);
  const watch = new Watch(w.game, process.env['W_BESIDE'] === '1' ? { every: 41 * TICKS_PER_DAY, ticks: 1500 } : null, true);
  const needs = watchNeeds(w.game, seed, OUT);
  const fought = keepFights(w.game, seed, peril, tree, OUT);
  const fights = process.env['W_FIGHTS'] === '1' ? new Fights(w.game) : null;
  const bodies = process.env['W_BODIES'] === '1' ? new Bodies(w.game) : null;
  const part = `${OUT}/${nameOf(ONE)}.part.json`;
  const state = setupThreeYearsFortress(w);
  let failed: string | undefined;
  let pileDay = process.env['W_PILE'] === '1' ? 20 : Infinity;
  let piled = 0;
  const [day = 0, thrown = 0] = chance.split('-').map(Number);
  let rolls = thrown;
  try {
    for (let y = 1; y <= years; y += 1) {
      while (w.tick < y * TICKS_PER_YEAR && watch.folk().length > 0) {
        if (rolls > 0 && dayOf(w.tick) >= day) for (; rolls > 0; rolls -= 1) for (const id of ['16', '18'] as const) w.game.world.rngFor(id).int(0, 99);
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, y * TICKS_PER_YEAR - w.tick));
        await fought();
        await watch.between();
        if (dayOf(w.tick) >= pileDay) {
          if (bodyPile(w.game)) { piled = dayOf(w.tick); pileDay = Infinity; } else pileDay += 1;
        }
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      await watch.year();
      writeFileSync(part, JSON.stringify({ peril, end: w.tick, ...watch.figures() }));
      if (watch.folk().length === 0) break;
    }
  } catch (e) { failed = `${dayOf(w.tick)}: ${String((e as Error).stack).slice(0, 1500)}`; }
  await fought(true);
  await needs();
  return { peril, piled, end: w.tick, hash: w.game.hash(), ...(failed === undefined ? {} : { failed }), ...watch.figures(), ...(fights === null ? {} : { fights: fights.figures() }), ...(bodies === null ? {} : bodies.figures()) };
}

async function game(one: string): Promise<void> {
  const [, seed = '', peril = '', years = '', tree = '', chance] = one.split(':');
  writeFileSync(`${OUT}/${nameOf(one)}.json`, JSON.stringify({ game: one, ...(await bot(seed, Number(peril), Number(years), tree, chance)) }));
  rmSync(`${OUT}/${nameOf(one)}.part.json`, { force: true });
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
    for (const watch of WATCHES) copyFileSync(watch, `${dir}/${watch}`);
    if (process.env['W_SCRIPT'] === '1') { rmSync(`${dir}/test/scenarios`, { recursive: true }); cpSync('test/scenarios', `${dir}/test/scenarios`, { recursive: true }); }
  }
  return dir;
}

describe('the long halls', () => {
  it.skipIf(ONE === '')('plays W_ONE', async () => { mkdirSync(OUT, { recursive: true }); await game(ONE); }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of W_GAMES', async () => {
    mkdirSync(OUT, { recursive: true });
    const queue = GAMES.map((name) => ({ name, dir: tree(name.split(':')[4] ?? 'new') }));
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['W_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const { name, dir } = one;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays W_ONE'], { cwd: dir, env: { ...process.env, W_ONE: name, W_OUT: OUT } });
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
