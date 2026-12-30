/**
 * T-1879: who wins the first two years, the traps, the door, the clock or the soldiers? On the branch t-traps-arms only.
 *
 *   hall:<seed>:<peril>:<years>:<gate>[+<switch>]    a hall of the script; gate `plain` or `traps` (play-test 65's four before each door, kept armed);
 *                                                    switches `first`, `sees`, `waits`, `nerve` (`@core/t1879`); T_STATES=1 saves each party's arrival
 *   replay:<k>/<n>:<set>:<ways>:<arms>:<times>       every n-th state whose name begins with `set`; ways joined by `+`: `s` the script's commands at their
 *                                                    old times (wrong for any arm in which the party stays longer: they open the doors to it),
 *                                                    `h` the same, but what opens the hall waits till the party is gone, `d` Hearth and every squad on Active, `c` no order at all; arms joined by `+`:
 *                                                    `base`, `noT`, `noS`, `noTS`, `first`, `sees`, `waits`, `nerve`
 *   from:<file>:<days>                               a play-test's save played on with no order till the next ambush, raid or siege comes, which is saved
 */
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections, loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';
import type { TestWorld } from '../scenarios/test-world';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

const GAMES = (process.env['T_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['T_ONE'] ?? '';
const OUT = process.env['T_OUT'] ?? resolve('out');
const STATES = process.env['T_DIR'] ?? resolve('../t1879-states');
const FILE = 'test/perf/t1879_traps.test.ts';
const FOLLOW = 6 * TICKS_PER_DAY;
const AFTER = TICKS_PER_DAY / 2;
const TRAPS_FROM = 50 * TICKS_PER_DAY;
const ARMED = new Set(['ambush', 'raid', 'siege']);

/** The orders of the hall's defence, and those of them that open it: the all-clear, and the script's look at the gate before it. */
const DEFENCE = new Set(['SetAlert', 'SetDoorMode', 'SetHatchMode', 'SquadOrder', 'SetSquadMode']);
const opens = (c: Cmd): boolean => (c.type === 'SetAlert' && c.level !== 'hearth') || ((c.type === 'SetDoorMode' || c.type === 'SetHatchMode') && c.mode !== 'locked' && c.mode !== 'lock_on_alert');

type Ev = Record<string, unknown> & { type: string };
type Cmd = { type: string; level?: string; mode?: string };
interface Said { readonly at: number; readonly via: 'apply' | 'submit'; readonly cmd: Cmd }
interface State { name: string; hall: string; peril: number; day: number; tick: number; party: number; kind: string; size: number; commands: Said[]; until: number }
interface TrapSystem { traps: Map<number, { kind: string; mode: string; state: string; loaded: number[] }> }

const dayOf = (tick: number): number => Math.floor(tick / TICKS_PER_DAY) + 1;
const nameOf = (one: string): string => one.replaceAll(/[:/+]/g, '_').slice(0, 150);
const folkOf = (game: HeadlessGame): number[] => {
  const { entities } = game.world;
  return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
};
const trapsOf = (game: HeadlessGame): TrapSystem => game.world.scheduler.byId('19') as unknown as TrapSystem;
const switches = (names: readonly string[]): void => {
  (globalThis as { T1879?: Record<string, boolean> }).T1879 = Object.fromEntries(names.map((n) => [n, true]));
};

/** One party from its arrival to its end: who struck, what felled it, what it cost, and its picklock's way. Read only. */
class Fight {
  readonly start: number;
  readonly folk: number;
  readonly soldiers: number;
  readonly traps: Record<string, number> = {};
  /** 18 § The hall lies open, at its arrival: `shut`, or where a raid would find the hall open with its alert doors shut. */
  readonly way: unknown;
  readonly marks: Record<string, number> = {};
  /** Blows at the party, hit or miss, by whose. */
  readonly blows = { dwarf: 0, dwarfHit: 0, beast: 0, other: 0 };
  /** Members out of the fight by what put them out: `trap`, `dwarf`, `beast`, `other`; and those whose nerve went. */
  readonly out: Record<string, number> = { trap: 0, dwarf: 0, beast: 0, other: 0 };
  fled = 0;
  springs = 0;
  caged = 0;
  readonly dead: { at: number; cause: string; by: string }[] = [];
  readonly wrecked: string[] = [];
  yard: Record<string, unknown> | null = null;
  loot = 0;
  animals = 0;
  turn: Record<string, unknown> | null = null;
  outcome = '';
  over = -1;
  readonly breakers: string[] = [];
  readonly pick: { id: number; end: string; endAt: number; at: number; worked: number; heard: string[]; picked: number; wrong: number; path: [number, number, number, number][] } = { id: 0, end: '', endAt: -1, at: -1, worked: 0, heard: [], picked: 0, wrong: 0, path: [] };
  private readonly others: [number, [number, number, number][]][] = [];
  private readonly mine = new Set<number>();
  private readonly hit = new Map<number, number>();
  private readonly gone = new Map<number, string>();
  private readonly table;

  constructor(private readonly game: HeadlessGame, readonly party: number, readonly kind: string, readonly size: number) {
    this.start = game.tick;
    this.table = game.registry.table<{ id: string }>('creatures');
    this.folk = folkOf(game).length;
    const way = game.world.readers.of<{ hallWay?(): { open: { tile: number; doorId: number } } | 'shut' | null }>('18').hallWay?.() ?? null;
    this.way = way === null || way === 'shut' ? way : { door: way.open.doorId, ...game.map.unpack(way.open.tile as never) };
    this.soldiers = game.world.entities.with(C.Soldier).length;
    for (const t of trapsOf(game).traps.values()) if (t.mode !== 'anyone') this.traps[`${t.kind} ${t.state}`] = (this.traps[`${t.kind} ${t.state}`] ?? 0) + 1;
  }

  private P(): Party | undefined { return this.game.world.entities.get(this.party as never, C.Party); }
  private mark(what: string): void { this.marks[what] ??= this.game.tick - this.start; }

  /** Whose hand: one of the hall's traps, a dwarf of it, a beast of it, or another's. */
  private whose(id: number): string {
    const { entities } = this.game.world;
    if (trapsOf(this.game).traps.has(id)) return 'trap';
    const faction = entities.get(id as never, C.Creature)?.faction;
    if (faction !== 'fortress') return 'other';
    return entities.has(id as never, C.Labors) ? 'dwarf' : 'beast';
  }

  see(e: Ev): void {
    const at = this.game.tick - this.start;
    const n = (k: string): number => Number(e[k]);
    if (e.type === 'AttackResolved') {
      if (this.mine.has(n('defenderId'))) {
        const by = this.whose(n('attackerId'));
        if (by === 'dwarf') { this.blows.dwarf += 1; if (e['outcome'] === 'hit') this.blows.dwarfHit += 1; this.mark('dwarf strikes'); }
        else if (by === 'beast') this.blows.beast += 1;
        else if (by === 'other') this.blows.other += 1;
      }
    } else if (e.type === 'DamageDealt') this.hit.set(n('defenderId'), n('attackerId'));
    else if (e.type === 'TrapTriggered') {
      if (this.mine.has(n('creatureId'))) { this.springs += 1; this.mark('trap'); }
    } else if (e.type === 'CreatureCaged') {
      if (this.mine.has(n('creatureId'))) { this.caged += 1; this.put(n('creatureId'), 'trap', 'caged'); }
    } else if (e.type === 'CreatureUnconscious') { if (this.mine.has(n('id'))) this.put(n('id'), this.whose(this.hit.get(n('id')) ?? 0), 'down'); }
    else if (e.type === 'HostileFled') { if (this.mine.has(n('id')) && !this.gone.has(n('id')) && this.over < 0 && this.P()?.state !== 'retreat') { this.fled += 1; if (n('id') === this.pick.id && this.pick.end === '') { this.pick.end = 'fled'; this.pick.endAt = at; } } }
    else if (e.type === 'CreatureDied') {
      const id = n('id');
      if (this.mine.has(id)) this.put(id, this.whose(n('killerId') || (this.hit.get(id) ?? 0)), 'dead');
      else if (e['faction'] === 'fortress') {
        if (this.table.byIndex(n('species'))?.id === 'dwarf') this.dead.push({ at, cause: String(e['cause']), by: this.mine.has(this.hit.get(id) ?? 0) ? 'party' : 'else' });
        else if (this.mine.has(this.hit.get(id) ?? 0)) this.animals += 1;
      }
    } else if (n('partyId') === this.party) {
      if (e.type === 'AmbushSprung') this.mark('sprung');
      else if (e.type === 'RaidShutOut') this.mark('no way in');
      else if (e.type === 'OutdoorWrecked') { if (e['what'] === 'building') this.wrecked.push(String(e['buildingType'])); }
      else if (e.type === 'YardLost') this.yard = { buildings: (e['buildings'] as unknown[]).length, crops: e['crops'], goods: e['goods'], animals: e['animals'], fences: e['fences'] };
      else if (e.type === 'ThiefEscaped') this.loot += 1;
      else if (e.type === 'LockPicked') { this.pick.picked += 1; if (e['wrong'] === true) this.pick.wrong += 1; this.mark('picked'); }
      else if (e.type === 'LockPickHeard') this.pick.heard.push(String(e['by']));
      else if (e.type === 'RaidEnded') { this.outcome = String(e['outcome']); this.over = this.game.tick; }
    } else if (e.type === 'DoorBroken' && this.over < 0) this.mark('door broken');
  }

  private put(id: number, by: string, how: string): void {
    const at = this.game.tick - this.start;
    if (id === this.pick.id && (this.pick.end === '' || this.pick.end === 'fled')) { this.pick.end = `${how} ${by}`; this.pick.endAt = at; }
    if (this.gone.has(id) || this.turn !== null) return;
    this.gone.set(id, by);
    this.out[by] = (this.out[by] ?? 0) + 1;
  }

  /** After each tick. */
  look(): void {
    if (this.over >= 0) return;
    const P = this.P();
    if (P === undefined) return;
    const { game } = this;
    const { entities } = game.world;
    const { map } = game;
    for (const m of P.members) if (!this.mine.has(m)) {
      this.mine.add(m);
      if (entities.get(m, C.Hostile)?.role === 'picklock') this.pick.id = m;
    }
    if (this.breakers.length === 0) this.breakers.push(...(P.breakers ?? []));
    const plan = P.breach?.['picklock'];
    if (plan?.working === true) { this.pick.worked += 1; if (this.pick.at < 0) this.pick.at = game.tick - this.start; }
    if (P.state === 'retreat' && this.turn === null) {
      const standing = P.members.filter((m) => entities.alive(m) && (entities.get(m, C.Creature)?.cagedIn ?? 0) === 0 && entities.get(m, C.Body)?.conscious !== false && entities.get(m, C.Hostile)?.nerveLost !== true).length;
      this.turn = { at: game.tick - this.start, morale: P.morale ?? -1, standing, members: P.members.length, outcome: P.outcome, captainLost: P.captainLost === true };
    }
    if (P.state === 'loiter') this.mark('waits');
    if (P.state === 'loiter' && P.goalUnreachable === true) this.mark('shut out');
    if ((game.tick - this.start) % 5 !== 0) return;
    const row: [number, number, number][] = [];
    for (const m of P.members) {
      const p = entities.get(m, C.Position);
      if (p === undefined) continue;
      if (!map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor) && entities.get(m, C.Hostile)?.nerveLost !== true) this.mark('under a roof');
      if (m === this.pick.id) this.pick.path.push([game.tick - this.start, p.x, p.y, p.z]); else row.push([p.x, p.y, p.z]);
    }
    if (this.pick.id !== 0) this.others.push([game.tick - this.start, row]);
  }

  /** What decided it (the plan's words): the hall's own loss, the clock, or what put most of the party out before it turned. */
  private decided(): string {
    if (this.dead.length * 2 > this.folk) return 'hall lost';
    if (this.turn === null) return this.over >= 0 ? 'wiped' : 'stays';
    const { morale, standing, members, captainLost } = this.turn as { morale: number; standing: number; members: number; captainLost: boolean };
    const broke = standing * 2 <= members || (morale >= 0 && (morale <= 20 || (captainLost && morale < 50)));
    if (!broke) return 'clock';
    const most = Math.max(...Object.values(this.out));
    if (most === 0) return this.springs > 0 ? 'trap' : this.blows.dwarf > 0 ? 'dwarf' : 'other';
    const who = Object.entries(this.out).filter(([, n]) => n === most).map(([k]) => k);
    return who.length > 1 && who.includes('trap') && who.includes('dwarf') ? 'trap and dwarf' : who[0]!;
  }

  /** The picklock's lead: ticks from its first coming within 5 tiles of where it ended (or worked) to the third other member's being there. */
  private lead(): { tick: number; band: number } | null {
    const path = this.pick.path;
    const till = this.pick.at >= 0 ? this.pick.at : this.pick.endAt;
    const goal = path.filter(([t]) => till < 0 || t <= till).at(-1);
    if (goal === undefined) return null;
    const near = (x: number, y: number): boolean => Math.max(Math.abs(x - goal[1]), Math.abs(y - goal[2])) <= 5;
    const tick = path.find(([, x, y]) => near(x, y))?.[0] ?? -1;
    const band = this.others.find(([, row]) => row.filter(([x, y]) => near(x, y)).length >= Math.min(3, this.size - 1))?.[0] ?? -1;
    return { tick, band };
  }

  result(): Record<string, unknown> {
    const { path: _path, ...pick } = this.pick;
    return { kind: this.kind, size: this.size, day: dayOf(this.start), folk: this.folk, soldiers: this.soldiers, traps: this.traps, open: this.way, breakers: this.breakers, n: this.dead.length, dead: this.dead, blows: this.blows, out: this.out,
      fled: this.fled, springs: this.springs, caged: this.caged, decided: this.decided(), outcome: this.outcome, ticks: (this.over >= 0 ? this.over : this.game.tick) - this.start, turn: this.turn, marks: this.marks,
      wrecked: this.wrecked, yard: this.yard, loot: this.loot, animals: this.animals, ...(this.pick.id === 0 ? {} : { pick: { ...pick, lead: this.lead() } }) };
  }
}

/** The four traps of play-test 65 before each of the script's two doors: a cage where whoever wants in must stand, a stone-fall on either side and one before it. */
function trapSites(w: TestWorld, state: { cx: number; cy: number; z: number }): [string, number][] {
  const row = (y: number, out: number): [string, number][] => [
    ['cage_trap', w.index(state.cx + 6, y, state.z)], ['stone_fall_trap', w.index(state.cx + 5, y, state.z)],
    ['stone_fall_trap', w.index(state.cx + 7, y, state.z)], ['stone_fall_trap', w.index(state.cx + 6, y + out, state.z)]];
  return [...row(state.cy + 4, -1), ...row(state.cy + 8, 1)];
}

/** What a player's mechanics do between two parties: what is not there is built, what has sprung is set again. */
function keepTraps(w: TestWorld, sites: readonly [string, number][], ours: Map<number, number>): void {
  const { entities, services } = w.game.world;
  const records = trapsOf(w.game).traps;
  for (const [type, tile] of sites) {
    const id = ours.get(tile);
    const record = id === undefined ? undefined : records.get(id);
    if (id === undefined || !entities.alive(id as never)) {
      try { ours.set(tile, w.build(type, tile, type === 'cage_trap' ? 'iron' : 'granite')); } catch { /* a tile not free yet: tomorrow */ }
    } else if (record !== undefined && record.state !== 'armed') {
      const item = w.spawnItem(type === 'cage_trap' ? 'cage' : 'raw_stone', type === 'cage_trap' ? 'oak' : 'granite', tile);
      (services.items as unknown as { install(id: number): void }).install(item);
      record.loaded = [item];
      record.state = 'armed';
    }
  }
}

async function hall(seed: string, peril: number, years: number, arm: string): Promise<void> {
  const [gate = '', ...on] = arm.split('+');
  switches(on);
  const keep = process.env['T_STATES'] === '1' && on.length === 0;
  mkdirSync(`${OUT}/states`, { recursive: true });
  const w = threeYearsWorld(seed, peril);
  const { game } = w;
  const { world } = game;
  const open: State[] = [];
  const fights: Fight[] = [];
  const deaths: [number, string, string][] = [];
  const known = new Set<number>();
  let inTick = false;
  let arrived: { id: number; kind: string; size: number }[] = [];
  const say = (via: Said['via'], cmd: unknown): void => { if (keep && !inTick) for (const s of open) if (game.tick < s.until) s.commands.push({ at: game.tick, via, cmd: structuredClone(cmd) as Cmd }); };
  const [step, apply, submit] = [world.step, world.applyCommand, world.submit];
  world.applyCommand = (c): ReturnType<typeof apply> => { say('apply', c); return apply.call(world, c); };
  world.submit = (c): void => { say('submit', c); submit.call(world, c); };
  world.onEvents((batch) => {
    for (const e of batch as unknown as Ev[]) {
      for (const f of fights) if (f.over < 0) f.see(e);
      if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id === 'dwarf') deaths.push([game.tick, String(e['cause']), fights.filter((f) => f.over < 0).map((f) => f.kind).join('+')]);
    }
  });
  const saves: Promise<void>[] = [];
  world.step = (): void => {
    inTick = true;
    try { step.call(world); } finally { inTick = false; }
    for (const id of world.entities.with(C.Party)) {
      const P = world.entities.get(id, C.Party);
      if (P === undefined || !ARMED.has(P.purpose) || known.has(id)) continue;
      known.add(id);
      arrived.push({ id, kind: P.purpose, size: Math.max(P.size, P.members.length) });
    }
    for (const a of arrived) {
      fights.push(new Fight(game, a.id, a.kind, a.size));
      if (!keep) continue;
      const state: State = { name: `${gate}_${seed.replace('three-years-', '')}_${a.kind}_${dayOf(game.tick)}`, hall: seed, peril, day: dayOf(game.tick), tick: game.tick, party: a.id, kind: a.kind, size: a.size, commands: [], until: game.tick + FOLLOW };
      open.push(state);
      saves.push(writeSave(gameHeader(game, 'manual'), gameSections(game), compressor).then((blob) => { writeFileSync(`${OUT}/states/${state.name}.deepholm`, blob); }));
    }
    arrived = [];
    for (const f of fights) f.look();
    for (const s of open.filter((x) => game.tick >= x.until)) { writeFileSync(`${OUT}/states/${s.name}.json`, JSON.stringify(s)); open.splice(open.indexOf(s), 1); }
  };
  const state = setupThreeYearsFortress(w);
  const sites = trapSites(w, state);
  const ours = new Map<number, number>();
  const living: number[] = [];
  const end = years * TICKS_PER_YEAR;
  let looked = -1;
  while (w.tick < end && folkOf(game).length > 0) {
    playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, end - w.tick, TICKS_PER_YEAR - (w.tick % TICKS_PER_YEAR)));
    await Promise.all(saves.splice(0));
    if (gate === 'traps' && w.tick >= TRAPS_FROM && dayOf(w.tick) !== looked && state.economy.phases.has('gate stood') && !world.entities.with(C.Party).some((id) => ARMED.has(world.entities.get(id, C.Party)?.purpose ?? ''))) {
      looked = dayOf(w.tick);
      keepTraps(w, sites, ours);
    }
    try { checkFortressWorkOrders(w, state); } catch (e) { console.log(`[order] ${w.tick} ${String(e)}`); }
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
    if (w.tick % TICKS_PER_YEAR === 0) living.push(folkOf(game).length);
  }
  for (const s of open) writeFileSync(`${OUT}/states/${s.name}.json`, JSON.stringify(s));
  writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify({ seed, peril, arm, end: w.tick, folk: folkOf(game).length, living, deaths, trapsBuilt: ours.size, wealth: Math.round(world.readers.of<{ wealth(): number }>('13').wealth()), renown: Math.round(world.readers.of<{ renown(): number }>('18').renown()), fights: fights.map((f) => f.result()), hash: game.hash() }));
}

/** One fight from its save, combat's stream of chance moved on by `luck`. */
async function fight(s: State, way: string, arm: string, luck: number): Promise<Record<string, unknown>> {
  switches(arm === 'noT' || arm === 'noTS' ? ['noTraps'] : arm === 'base' || arm === 'noS' ? [] : [arm]);
  const { game } = await loadGame(new Uint8Array(readFileSync(`${STATES}/${s.name}.deepholm`)), { compress: compressor });
  const { world } = game;
  for (let k = 0; k < luck * 7; k += 1) world.rngFor('16').nextU32();
  const f = new Fight(game, s.party, s.kind, s.size);
  const start = game.tick;
  world.onEvents((batch) => { for (const e of batch as unknown as Ev[]) f.see(e); });
  f.look();
  const squads = (): readonly { id: number }[] => world.readers.of<{ squads(): readonly { id: number }[] }>('16').squads();
  const noSquads = arm === 'noS' || arm === 'noTS';
  if (noSquads) for (const q of [...squads()]) world.applyCommand({ type: 'DisbandSquad', squadId: q.id } as never);
  const queue = way === 'c' ? [] : s.commands.filter((c) => !(noSquads && c.cmd.type.includes('Squad')));
  let refused = 0;
  let alarm = false;
  let calm = false;
  const held: Said[] = [];
  let unheard = 0;
  const give = (c: Said): void => { try { if (c.via === 'apply') world.applyCommand(structuredClone(c.cmd) as never); else world.submit(structuredClone(c.cmd) as never); } catch { refused += 1; } };
  while (game.tick < start + FOLLOW && (f.over < 0 || game.tick < f.over + AFTER) && folkOf(game).length > 0) {
    while (queue.length > 0 && queue[0]!.at <= game.tick) {
      const c = queue.shift()!;
      if (way === 'd' && f.over < 0 && DEFENCE.has(c.cmd.type)) continue;
      if (way === 'h' && f.over < 0 && DEFENCE.has(c.cmd.type) && (held.length > 0 || opens(c.cmd))) { held.push(c); continue; }
      give(c);
    }
    if (way === 'h') {
      if (f.over >= 0) for (const c of held.splice(0)) give(c);
      else if ((s.kind !== 'ambush' || f.marks['sprung'] !== undefined) && world.fortress.alert !== 'hearth') { unheard += 1; if (unheard === 20) world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never); } else unheard = 0;
    }
    if (way === 'd') {
      if (!alarm && (s.kind !== 'ambush' || f.marks['sprung'] !== undefined)) {
        alarm = true;
        world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
        for (const q of squads()) world.applyCommand({ type: 'SetSquadMode', squadId: q.id, mode: 'active' } as never);
      } else if (alarm && !calm && f.over >= 0) { calm = true; world.applyCommand({ type: 'SetAlert', level: 'calm' } as never); }
    }
    world.step();
    f.look();
  }
  return { state: s.name, hall: s.hall, peril: s.peril, way, arm, luck, refused, left: folkOf(game).length, ...f.result(), hash: game.hash() };
}

async function replay(part: string, set: string, ways: string, arms: string, times: number): Promise<void> {
  const [k, n] = part.split('/').map(Number) as [number, number];
  const names = readdirSync(STATES).filter((f) => f.endsWith('.json') && f.startsWith(set)).sort();
  const states = names.map((f) => JSON.parse(readFileSync(`${STATES}/${f}`, 'utf8')) as State & { breakers?: string[] }).filter((s) => s.day <= Number(process.env['T_TO'] ?? 224));
  const rows: Record<string, unknown>[] = [];
  for (const s of states.filter((_, i) => i % n === k)) {
    for (const way of ways.split('+')) for (let luck = 0; luck < times; luck += 1) {
      let picks = true;
      for (const arm of ['base', ...arms.split('+').filter((a) => a !== 'base')]) {
        if ((arm === 'waits' || arm === 'nerve') && s.kind !== 'ambush') continue;
        if ((arm === 'first' || arm === 'sees') && !picks) continue;
        try {
          const row = await fight(s, way, arm, luck);
          if (arm === 'base') picks = row['pick'] !== undefined;
          rows.push(row);
        } catch (e) { rows.push({ state: s.name, way, arm, luck, failed: String((e as Error).stack).slice(0, 800) }); }
      }
    }
    writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify(rows));
  }
}

/** A play-test's save, played on with no order till the next armed party comes. */
async function from(file: string, days: number): Promise<void> {
  mkdirSync(`${OUT}/states`, { recursive: true });
  switches([]);
  const { game } = await loadGame(new Uint8Array(readFileSync(`${STATES}/${file}.deepholm`)), { compress: compressor });
  const { world } = game;
  const start = game.tick;
  const here = (): number => world.entities.with(C.Party).find((id) => { const P = world.entities.get(id, C.Party); return P !== undefined && ARMED.has(P.purpose) && P.state !== 'retreat' && P.state !== 'gone'; }) ?? 0;
  while (here() === 0 && game.tick < start + days * TICKS_PER_DAY) world.step();
  const id = here();
  const P = id === 0 ? undefined : world.entities.get(id as never, C.Party);
  if (P === undefined) { writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify({ file, day: dayOf(start), none: true })); return; }
  const [hallName = '', peril = '0'] = file.split('_');
  const name = `hand_${hallName}-${peril}_${P.purpose}_${dayOf(game.tick)}_${file.split('_').slice(2).join('-')}`;
  writeFileSync(`${OUT}/states/${name}.deepholm`, await writeSave(gameHeader(game, 'manual'), gameSections(game), compressor));
  const state: State = { name, hall: hallName, peril: Number(peril.replace('p', '')), day: dayOf(game.tick), tick: game.tick, party: id, kind: P.purpose, size: Math.max(P.size, P.members.length), commands: [], until: 0 };
  writeFileSync(`${OUT}/states/${name}.json`, JSON.stringify(state));
  const f = new Fight(game, id, P.purpose, state.size);
  writeFileSync(`${OUT}/${nameOf(ONE)}.json`, JSON.stringify({ file, day: dayOf(start), name, waited: game.tick - start, sprung: P.ambushSprung === true, folk: f.folk, soldiers: f.soldiers, traps: f.traps, open: f.way, state: P.state, breakers: P.breakers }));
}

describe('T-1879, the traps of the first two years', () => {
  it.skipIf(ONE === '')('plays T_ONE', async () => {
    mkdirSync(OUT, { recursive: true });
    const [kind = '', a = '', b = '', c = '', d = '', e = ''] = ONE.split(':');
    if (kind === 'hall') await hall(a, Number(b), Number(c), d);
    else if (kind === 'from') await from(a, Number(b));
    else await replay(a, b, c, d, Number(e));
  }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of T_GAMES', async () => {
    mkdirSync(OUT, { recursive: true });
    const branch = process.env['T_BRANCH'];
    if (branch !== undefined && !existsSync(STATES)) {
      execFileSync('git', ['fetch', '--depth', '1', 'origin', branch], { stdio: 'inherit' });
      execFileSync('git', ['worktree', 'add', '--detach', STATES, 'FETCH_HEAD'], { stdio: 'inherit' });
    }
    const queue = [...GAMES];
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['T_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const name = one;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/${nameOf(name)}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILE, '-t', 'plays T_ONE'], { env: { ...process.env, T_ONE: name, T_OUT: OUT, T_DIR: STATES } });
          child.stdout.pipe(log, { end: false });
          child.stderr.pipe(log, { end: false });
          child.on('close', (x) => { log.end(); done(x); });
        });
        console.log(`[game] ${name} ${String(code)} ${Math.round((Date.now() - t0) / 1000)} s`);
        if (code !== 0) failed.push(name);
      }
    }));
    expect(failed, 'games that failed').toEqual([]);
  }, 18_000_000);

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { expect(FOLLOW).toBe(7200); });
});
