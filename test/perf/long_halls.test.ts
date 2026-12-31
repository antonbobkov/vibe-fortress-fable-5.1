/**
 * The long halls: the three-year script played on for years, on this code or an older commit's, with everything counted by year.
 * The base of 2026-12-29 and how to pair a change with it: `docs/process/testing-strategy.md` § The long halls. `W_GAMES` names
 * the games, comma-separated; `W_AT_ONCE` (4) at once, each in a process of its own:
 *
 *   bot:<seed>:<peril>:<years>:<tree>   on the code of `tree`: `new` (this one), or the full id of a pushed commit
 *
 * `W_BESIDE=1`: every 41 days the game is saved, loaded and played beside itself for 1,500 ticks, which must come out the same.
 * Each writes `out/bot_*.json`; `node scripts/halls-compare.mjs <folder> <tree> <folder> <tree>` sets two trees side by side.
 */
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C, ItemFlag } from '@core/components';
import { TileFlag } from '@core/map3d';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { compressor } from '@platform/compress';
import { watchInvariants, type Finding } from '../scenarios/invariants';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const GAMES = (process.env['W_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['W_ONE'] ?? '';
const OUT = process.env['W_OUT'] ?? resolve('out');
const FILE = 'test/perf/long_halls.test.ts';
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
    const { deaths, raids, years, events, findings, oldJobs, stood, shadows, sprung, folkYears, madeYears, tradeYears, jobsYears } = this;
    return { deaths, raids, years, findings: findings.map((f) => ({ inv: f.inv, cls: f.cls, count: f.count, first: f.firstTick, last: f.lastTick, samples: f.samples.slice(0, 3) })), oldJobs, stood, shadows, sprung, folkYears, madeYears, tradeYears, jobsYears, events };
  }
}

/** PROBE, not for master: who is out of doors by the hour, and, at each ambush, where each dwarf was and what he did; who died, and where. Read only. */
class Doors {
  /** By year, by hour of the day, with no hostile party on the map: grown dwarves, those outdoors, soldiers left out of both; and what the ones outdoors did. */
  readonly hours: { folk: number[]; out: number[] }[] = [];
  readonly outAt: Record<string, number>[] = [];
  readonly allAt: Record<string, number>[] = [];
  readonly ambushes: { tick: number; tile: number[] | null; size: number; folk: number; out: number; soldiersOut: number; outAt: Record<string, number>; who: Record<string, unknown[]> }[] = [];
  readonly dead: Record<string, unknown>[] = [];
  private readonly calm = new Map<number, string>();
  private readonly hitBy = new Map<number, [string, number]>();
  private squads = new Set<number>();
  private readonly last = new Map<number, unknown[]>();
  private readonly inSquad = new Map<number, number>();

  constructor(private readonly game: HeadlessGame) {
    const { world } = game;
    world.onEvents((batch) => { for (const e of batch) this.see(e as never); });
    const step = world.step;
    world.step = (): void => { step.call(world); this.tick(); };
  }

  private grown(): number[] { return this.game.world.readers.of<{ adults(): number[] }>('10').adults().filter((id) => this.game.world.entities.get(id, C.Creature)?.faction === 'fortress' && this.game.world.entities.alive(id)); }
  private xyz(id: number): number[] | null { const p = this.game.world.entities.get(id, C.Position); return p === undefined ? null : [p.x, p.y, p.z]; }
  private open(id: number): boolean { const p = this.xyz(id); return p !== null && this.game.map.hasFlag(this.game.map.index(p[0]!, p[1]!, p[2]!), TileFlag.Outdoor); }
  private doing(id: number): string {
    const b = this.game.world.entities.get(id, C.Brain);
    return b === undefined ? '?' : b.behavior === 'idle' ? 'idle' : b.behavior === 'patient' || b.behavior === 'duty' ? b.behavior : `${b.behavior}:${b.activity}`;
  }
  /** Tiles to the nearest door of the hall, as the crow flies, a level counting four. */
  private toDoor(id: number): number {
    const at = this.xyz(id);
    if (at === null) return -1;
    let best = 999;
    for (const b of this.game.world.entities.with(C.Building)) {
      const row = this.game.world.entities.get(b, C.Building);
      if (row?.state !== 'built' || this.game.registry.table<{ id: string }>('buildings').byIndex(row.type)?.id !== 'door') continue;
      const { x, y, z } = this.game.map.unpack(row.origin);
      best = Math.min(best, Math.max(Math.abs(x - at[0]!), Math.abs(y - at[1]!)) + 4 * Math.abs(z - at[2]!));
    }
    return best;
  }
  private species(id: number): string { return this.game.registry.table<{ id: string }>('creatures').byIndex(this.game.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? ''; }

  private see(e: Record<string, unknown> & { type: string }): void {
    const { tick, world: { entities } } = this.game;
    if (e.type === 'AttackResolved' && e['outcome'] === 'hit') this.hitBy.set(Number(e['defenderId']), [this.species(Number(e['attackerId'])), tick]);
    else if (e.type === 'AmbushSprung') {
      const party = Number(e['partyId']);
      const size = entities.with(C.Hostile).filter((h) => entities.get(h, C.Hostile)?.partyId === party).length;
      const outAt: Record<string, number> = {}; const who: Record<string, unknown[]> = {};
      let out = 0; let soldiersOut = 0; const folk = this.grown();
      for (const id of folk) {
        const open = this.open(id); const soldier = this.squads.has(id); const what = this.calm.get(id) ?? this.doing(id);
        if (open) { if (soldier) soldiersOut += 1; else { out += 1; outAt[what] = (outAt[what] ?? 0) + 1; } }
        who[id] = [soldier ? 1 : 0, open ? 1 : 0, what, open ? this.toDoor(id) : 0, this.xyz(id)];
      }
      const t = typeof e['tile'] === 'number' && e['tile'] >= 0 ? this.game.map.unpack(e['tile']) : null;
      this.ambushes.push({ tick, tile: t === null ? null : [t.x, t.y, t.z], size, folk: folk.length, out, soldiersOut, outAt, who });
    } else if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && this.game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id === 'dwarf') {
      const id = Number(e['id']); const hit = this.hitBy.get(id);
      this.dead.push({ tick, id, cause: e['cause'], by: hit?.[0] ?? '', hit: hit?.[1] ?? -1, soldier: tick - (this.inSquad.get(id) ?? -1e9) <= TICKS_PER_DAY, last: this.last.get(id) ?? null, was: this.calm.get(id) ?? '', sprung: this.ambushes.length - 1 });
    }
  }

  private tick(): void {
    const { tick, world: { entities } } = this.game;
    if (tick % 10 === 0) for (const id of this.grown()) { const b = entities.get(id, C.Brain)?.behavior; if (b !== 'flee' && b !== 'patient' && b !== 'retreat') this.calm.set(id, this.doing(id)); }
    if (tick % 10 === 0) for (const id of this.grown()) this.last.set(id, [tick, this.open(id) ? 1 : 0, this.doing(id), this.xyz(id)]);
    if (tick % 50 !== 0) return;
    this.squads = new Set(entities.with(C.Squad).flatMap((s) => [...(entities.get(s, C.Squad)?.members ?? [])]));
    for (const id of this.squads) this.inSquad.set(id, tick);
    if (entities.with(C.Hostile).some((h) => (entities.get(h, C.Hostile)?.partyId ?? 0) !== 0 && entities.alive(h))) return;
    const y = yearOf(tick); const hour = Math.floor((tick % TICKS_PER_DAY) / 50);
    const row = (this.hours[y] ??= { folk: Array<number>(24).fill(0), out: Array<number>(24).fill(0) });
    const at = (this.outAt[y] ??= {}); const all = (this.allAt[y] ??= {});
    for (const id of this.grown()) {
      if (this.squads.has(id)) continue;
      const what = this.doing(id); all[what] = (all[what] ?? 0) + 1;
      row.folk[hour] = (row.folk[hour] ?? 0) + 1;
      if (this.open(id)) { row.out[hour] = (row.out[hour] ?? 0) + 1; at[what] = (at[what] ?? 0) + 1; }
    }
  }

  figures(): Record<string, unknown> { const { hours, outAt, allAt, ambushes, dead } = this; return { hours, outAt, allAt, ambushes, dead }; }
}

async function bot(seed: string, peril: number, years: number, chance = ''): Promise<Record<string, unknown>> {
  const w = threeYearsWorld(seed, peril);
  const watch = new Watch(w.game, process.env['W_BESIDE'] === '1' ? { every: 41 * TICKS_PER_DAY, ticks: 1500 } : null, true);
  const doors = new Doors(w.game); const marks: string[] = [];
  const state = setupThreeYearsFortress(w);
  // `<day>-<n>`: n rolls of 16 and 18 thrown away on that day: another path from there by chance alone.
  const [day = 0, thrown = 0] = chance.split('-').map(Number);
  let rolls = thrown;
  let failed: string | undefined;
  try {
    for (let y = 1; y <= years; y += 1) {
      while (w.tick < y * TICKS_PER_YEAR && watch.folk().length > 0) {
        if (rolls > 0 && dayOf(w.tick) >= day) for (; rolls > 0; rolls -= 1) for (const id of ['16', '18'] as const) w.game.world.rngFor(id).int(0, 99);
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, y * TICKS_PER_YEAR - w.tick));
        await watch.between();
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
      await watch.year(); marks.push(w.game.hash());
      if (watch.folk().length === 0) break;
    }
  } catch (e) { failed = `${dayOf(w.tick)}: ${String((e as Error).stack).slice(0, 1500)}`; }
  return { peril, end: w.tick, hash: w.game.hash(), ...(failed === undefined ? {} : { failed }), ...watch.figures(), marks, doors: doors.figures() };
}

async function game(one: string): Promise<void> {
  const [, seed = '', peril = '', years = '', , chance] = one.split(':');
  writeFileSync(`${OUT}/${nameOf(one)}.json`, JSON.stringify({ game: one, ...(await bot(seed, Number(peril), Number(years), chance)) }));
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
