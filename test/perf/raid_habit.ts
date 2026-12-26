/**
 * The scripted player's raids (reports/audits/2026-12-26-raids-over-years.md): a simple habit on top of the three-year script, and a
 * watch that only looks on. `THREE_YEARS_RAIDS` names the player: `none` (a hall in a land with places, which sends nobody), `safe`,
 * `robs` (as `safe`, and it robs those who trade with it too) or `greedy`. The land is `threeYearsLand` of the fortress script.
 */
import { Pocket } from '@app/pocket';
import { SortieTrials, turnBackAt } from '@app/sortie-record';
import { C } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { PocketTaking } from '@core/pocket';
import { trialEnd } from '@core/reckoning';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items';
import { goodWorth, HOME_DAY_WORTH, placeKey, type PlaceInReach, type PlaceView, type SortieOrder, type SortiesReader, type SortieWay, type TurnBack } from '@systems/sorties';
import { scriptRecord } from '../scenarios/script-commands';
import type { TestWorld } from '../scenarios/test-world';
import type { FortressState } from '../scenarios/three_years_fortress';

export type Raider = 'none' | 'safe' | 'robs' | 'greedy';
/** Of so many trials each order is tried on first, and the good ones on. */
const FIRST_LOOK = 8;
const TRIALS = 24;
const RAIDS_A_SEASON = 2;
/** What a dwarf dead or taken is held against a raid's goods for by the player who is careful, in marks. */
const LIFE_WORTH = 300;
/** Days until the player looks again after finding nothing, and until he tries again an order that was bad. */
const LOOK_AGAIN_DAYS = 9;
const BAD_FOR_DAYS = 56;
const SCOUT_DAYS = 5;

interface Tried { place: string; kind: string; way: SortieWay; days: number; n: number; good: number; worth: number; lost: number; order: SortieOrder }
export interface RaidRow {
  day: number; place: string; kind: string; way: string; days: number; went: number; due: { good: number; of: number; worth: number; lost: number } | null;
  left?: number; back?: number; outcome?: string; dead?: number; taken?: number; worth?: number; kit?: number;
}
export interface RaidYear {
  year: number; pop: number; away: number; wealth: number; mood: number; homeDead: number; awayDead: number; diedAfter: number; raids: number; worth: number; daysAway: number;
  came: number; revenge: number; revengeDead: number; metEmpty: number; metEmptyDead: number; metFull: number; metFullDead: number;
  taken: number; back: number; lostForGood: number; walkers: number; beasts: number; caravans: number; caravansLost: number; standing: Record<string, number>; renown: number; soldiers: number;
}
export interface RaidFigures {
  raider: Raider; years: RaidYear[]; rows: RaidRow[]; looks: { day: number; places: number; tried: number; safe: number; six: number; best: string }[]; ms: number; held: number;
  left: { heard: Record<string, number>; empty: Record<string, number>; reach: Record<string, number> };
  refused: Record<string, number>;
  /** Days on which nobody could be sent, by the first reason, from the second year. */
  why: Record<string, number>;
}

export class RaidHabit {
  readonly figures: RaidFigures;
  private readonly unsub: () => void;
  private readonly bad = new Map<string, number>();
  private lookedDay = -1;
  private nextLook = DAYS_PER_YEAR;
  private season = -1;
  private raids = 0;
  private scouted = false;
  private y: RaidYear;
  private moods: number[] = [];
  private readonly parties = new Map<number, { cause: boolean; empty: boolean; ended: number }>();
  private cause = false;
  private readonly home = new Map<EntityId, number>();
  private readonly deaths: string[] = [];

  constructor(private readonly w: TestWorld, private readonly state: FortressState, raider: Raider) {
    this.figures = { raider, years: [], rows: [], looks: [], ms: 0, held: 0, left: { heard: {}, empty: {}, reach: {} }, refused: {}, why: {} };
    this.y = this.fresh(1);
    this.unsub = w.game.world.onEvents((batch) => { for (const e of batch) this.see(e); });
  }

  private get reader(): SortiesReader { return this.w.readers.of<SortiesReader>('27'); }
  private get day(): number { return Math.floor(this.w.tick / TICKS_PER_DAY); }

  private fresh(year: number): RaidYear {
    return { year, pop: 0, away: 0, wealth: 0, mood: 0, homeDead: 0, awayDead: 0, diedAfter: 0, raids: 0, worth: 0, daysAway: 0, came: 0, revenge: 0, revengeDead: 0, metEmpty: 0, metEmptyDead: 0, metFull: 0, metFullDead: 0,
      taken: 0, back: 0, lostForGood: 0, walkers: 0, beasts: 0, caravans: 0, caravansLost: 0, standing: {}, renown: 0, soldiers: 0 };
  }

  /** Once a block of ticks. */
  step(): void {
    this.answer();
    if (this.day === this.lookedDay) return;
    this.lookedDay = this.day;
    this.count();
    const season = Math.floor(this.day / DAYS_PER_SEASON);
    if (season !== this.season) { this.season = season; this.raids = 0; this.scouted = false; }
    if (this.figures.raider === 'none' || this.day < this.nextLook || this.raids >= RAIDS_A_SEASON || this.reader.current() !== undefined || this.w.game.world.fortress.alert !== 'calm') return;
    const squad = this.squad();
    if (squad === 0) return;
    const start = Date.now();
    const best = this.look(squad);
    this.figures.ms += Date.now() - start;
    if (best !== undefined && this.send(best.order)) {
      this.raids += 1;
      this.figures.rows.push({ day: this.day + 1, place: best.place, kind: best.kind, way: best.way, days: best.days, went: this.reader.check(best.order).goes.length + best.order.hands.length,
        due: { good: best.good, of: best.n, worth: Math.round(best.worth), lost: Math.round(best.lost * 100) / 100 } });
      return;
    }
    this.nextLook = this.day + LOOK_AGAIN_DAYS;
    if (!this.scouted) this.scout();
  }

  /** The first squad of soldiers, four or more of them whole (the hurt stay in bed), while another two or more under arms stay and nobody is short at home; the greedy one leaves whom he leaves. */
  private squad(): EntityId {
    const { entities } = this.w.game.world;
    const choices = this.reader.choices();
    const whole = (id: EntityId): boolean => { const b = entities.get(id, C.Body); return b !== undefined && b.blood >= b.maxBlood * 0.9 && b.parts.every((p) => p.destroyed || p.hp >= p.maxHp * 0.9); };
    const at = choices.squads.find((s) => s.id === this.state.squadId);
    const no = (why: string): EntityId => { this.figures.why[why] = (this.figures.why[why] ?? 0) + 1; return 0; };
    if (at === undefined || at.goes.length + at.stays.length < 4) return no('no squad of four');
    if (at.goes.length < 4) return no(`fewer than four: ${at.stays[0]?.why ?? ''}`);
    if (!at.goes.every(whole)) return no('one is hurt');
    const watch = new Set((this.state.watch ?? []).map((x) => x.squadId));
    const others = choices.squads.filter((s) => s.id !== at.id && !watch.has(s.id)).reduce((n, s) => n + s.goes.length, 0);
    if (this.figures.raider === 'greedy') return at.id;
    return others < 2 ? no('no other squad stays') : choices.adults < 3 * at.goes.length ? no('too few at home') : at.id;
  }

  private look(squad: EntityId): Tried | undefined {
    const { raider } = this.figures;
    const greedy = raider === 'greedy';
    const trials = new SortieTrials(this.w.game);
    const choices = this.reader.choices();
    const mine = new Set<EntityId>([...Object.values(this.state.economy.specialists), this.state.economy.brewer ?? 0, this.state.economy.broker?.id ?? 0]);
    const medics = choices.hands.filter((h) => h.as.includes('medic'));
    const medic = medics.length < 2 ? undefined : medics.find((h) => !mine.has(h.id));
    const beasts = choices.beasts.slice(0, 4).map((b) => b.id);
    const tried: Tried[] = [];
    let places = 0;
    for (const p of this.reader.seen()) {
      if (p.known === 'rumoured' || p.empty !== undefined) continue;
      places += 1;
      for (const way of ['storm', 'sneak'] as const) {
        const key = `${p.key} ${way}`;
        if ((this.bad.get(key) ?? -1) > this.day) continue;
        const order = this.order(p, way, squad, medic === undefined ? [] : [medic.id], beasts, greedy ? 'half' : 'third');
        if (order === undefined) continue;
        const t = this.trials(trials, order, p, way, greedy ? 0.6 : 0.9);
        if (t === undefined) continue;
        tried.push(t);
        if (t.good < t.n * 0.5) this.bad.set(key, this.day + BAD_FOR_DAYS);
      }
    }
    const share = (t: Tried): number => t.good / t.n;
    const people = (t: Tried): number => this.reader.check(t.order).goes.length + t.order.hands.length;
    // The careful one holds the work left at home and the dwarves lost against the goods; the greedy one sees the goods.
    const gain = (t: Tried): number => (greedy ? t.worth : t.worth - people(t) * t.days * HOME_DAY_WORTH - t.lost * LIFE_WORTH);
    const safe = tried.filter((t) => t.n >= TRIALS && share(t) >= 0.9);
    const six = tried.filter((t) => t.n >= TRIALS && share(t) >= 0.6);
    const best = (greedy ? six : safe).filter((t) => gain(t) > 0).sort((a, b) => gain(b) - gain(a))[0];
    this.figures.looks.push({ day: this.day + 1, places, tried: tried.length, safe: new Set(safe.map((t) => t.place)).size, six: new Set(six.map((t) => t.place)).size, best: best === undefined ? '' : `${best.kind} ${best.way}` });
    return best;
  }

  private order(p: PlaceView, way: SortieWay, squad: EntityId, hands: EntityId[], beasts: EntityId[], turnBack: TurnBack): SortieOrder | undefined {
    const bare: SortieOrder = { place: p.key, way, squads: [squad], members: [], hands, beasts, first: [], turnBack, confirmed: [] };
    const asks = this.reader.check(bare);
    const robs = asks.confirmations.some((c) => c.kind === 'robs');
    if (robs && this.figures.raider === 'safe') return undefined;
    const order = { ...bare, confirmed: asks.confirmations.map((c) => c.id) };
    const refusal = this.reader.check(order).refusals[0];
    if (refusal === undefined) return order;
    this.figures.refused[refusal.reason] = (this.figures.refused[refusal.reason] ?? 0) + 1;
    return undefined;
  }

  private trials(trials: SortieTrials, order: SortieOrder, p: PlaceView, way: SortieWay, least: number): Tried | undefined {
    const record = trials.record(order);
    if (record === null) return undefined;
    const went = record.party.squads.reduce((n, s) => n + s.members.length, 0) + order.hands.length;
    let good = 0; let worth = 0; let lost = 0; let n = 0;
    const go = (to: number): void => {
      for (; n < to; n += 1) {
        const end = trialEnd(new Pocket({ ...record, ...trials.patch(order, n + 1), turnBack: turnBackAt(order.turnBack, went) }).seal());
        if (end.outcome !== 'turned_back' && end.outcome !== 'lost') good += 1;
        worth += this.worth(end.takings);
        lost += end.gone + end.taken;
      }
    };
    go(FIRST_LOOK);
    if (good >= Math.floor(FIRST_LOOK * least)) go(TRIALS);
    return { place: p.key, kind: p.kind, way, days: this.reader.check(order).days.total, n, good, worth: worth / n, lost: lost / n, order };
  }

  private worth(takings: readonly PocketTaking[]): number {
    return takings.reduce((sum, t) => sum + goodWorth(t, this.w.game.registry) * t.count, 0);
  }

  private give(cmd: Parameters<TestWorld['game']['world']['applyCommand']>[0]): boolean {
    const r = this.w.game.world.applyCommand(cmd);
    const { accepted, rejected } = scriptRecord(this.w);
    if (r.ok) accepted.set(cmd.type, (accepted.get(cmd.type) ?? 0) + 1);
    else rejected.set(`${cmd.type}:${r.reason}`, (rejected.get(`${cmd.type}:${r.reason}`) ?? 0) + 1);
    return r.ok;
  }

  private send(order: SortieOrder): boolean {
    return this.give({ type: 'SendSortie', ...order });
  }

  /** One goes to look at the nearest place that is only rumoured, once a season. */
  private scout(): void {
    const rumour = this.reader.seen().find((p) => p.known === 'rumoured' && p.days <= SCOUT_DAYS);
    const mine = new Set<EntityId>([...Object.values(this.state.economy.specialists), this.state.economy.brewer ?? 0, this.state.economy.broker?.id ?? 0, ...(this.state.watch ?? []).map((x) => x.dwarfId)]);
    const who = this.reader.choices().hands.find((h) => !mine.has(h.id) && !h.as.includes('medic') && !h.as.includes('miner'));
    if (rumour === undefined || who === undefined) return;
    this.scouted = this.send({ place: rumour.key, way: 'scout', squads: [], members: [who.id], hands: [], beasts: [], first: [], turnBack: 'first', confirmed: this.reader.check({ place: rumour.key, way: 'scout', squads: [], members: [who.id], hands: [], beasts: [], first: [], turnBack: 'first', confirmed: [] }).confirmations.map((c) => c.id) });
  }

  /** Somebody is missing at the muster: go without one or two, or wait. A price that can be paid is paid. */
  private answer(): void {
    if (this.figures.raider === 'none') return;
    const s = this.reader.current();
    if (s?.state === 'mustering' && s.muster?.asks !== undefined) {
      const missing = s.muster.missing.map((m) => m.id);
      this.give(missing.length <= 1 ? { type: 'AnswerMuster', sortieId: s.id, answer: 'go', without: missing } : { type: 'AnswerMuster', sortieId: s.id, answer: 'wait', without: [] });
    }
    for (const h of this.reader.held()) if (h.ransom !== undefined && h.due === undefined) this.give({ type: 'PayRansom', dwarfId: h.id });
  }

  // ---------- what is looked at ----------

  private count(): void {
    const { w, y } = this;
    const { entities } = w.game.world;
    const dwarves = w.readers.of<DwarvesReader>('10');
    const away = dwarves.away();
    y.daysAway += away.length;
    const moods = dwarves.list().flatMap((id) => { const m = entities.get(id, C.Mood); return m === undefined ? [] : [m.value]; });
    if (moods.length > 0) this.moods.push(moods.reduce((a, b) => a + b, 0) / moods.length);
    if (this.day > 0 && this.day % DAYS_PER_YEAR === 0 && this.figures.years.length < this.day / DAYS_PER_YEAR) this.close();
  }

  private close(): void {
    const { w, y } = this;
    const dwarves = w.readers.of<DwarvesReader>('10');
    y.pop = dwarves.list().length + dwarves.away().length;
    y.away = dwarves.away().length;
    y.wealth = w.readers.of<ItemsReader>('13').wealth();
    y.mood = Math.round((10 * this.moods.reduce((a, b) => a + b, 0)) / Math.max(1, this.moods.length)) / 10;
    y.renown = Math.round(w.readers.of<{ renown(): number }>('18').renown());
    y.standing = { ...w.game.world.fortress.reputation };
    y.soldiers = w.readers.of<CombatReader>('16').squads().reduce((n, s) => n + s.members.length, 0);
    this.moods = [];
    this.figures.years.push(y);
    this.y = this.fresh(y.year + 1);
  }

  private see(e: GameEvent): void {
    const { y } = this;
    const type: string = e.type;
    const row = (): RaidRow | undefined => this.figures.rows[this.figures.rows.length - 1];
    const out = (): boolean => { const s = this.reader.current(); return s !== undefined && s.order.way !== 'scout' && s.state !== 'mustering'; };
    switch (type) {
      case 'ThreatWarning': this.cause = e['cause'] !== undefined; return;
      case 'RaidArrived': {
        const kind = String(e['kind'] ?? 'raid');
        if (kind === 'thief' || kind === 'caravan') return;
        const cause = kind === 'raid' && this.cause;
        if (kind === 'raid') this.cause = false;
        const empty = out();
        y.came += 1;
        if (cause) y.revenge += 1;
        if (empty) y.metEmpty += 1; else y.metFull += 1;
        this.parties.set(Number(e['partyId']), { cause, empty, ended: Infinity });
        return;
      }
      case 'RaidEnded': { const p = this.parties.get(Number(e['partyId'])); if (p !== undefined) p.ended = this.w.tick + 2 * TICKS_PER_DAY; return; }
      case 'CreatureDied': {
        if (e['species'] !== this.w.game.registry.table('creatures').index('dwarf') || e['faction'] === 'wild') return;
        if (e['faction'] !== undefined && e['faction'] !== 'fortress') return;
        this.deaths.push(`t${this.w.tick} ${JSON.stringify(e)} carries ${this.w.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(Number(e['id'])).join(' ')}`);
        if (this.deaths.length > 12) this.deaths.shift();
        // Those who fell on a raid, or died where they were held, are counted there.
        if (String(e['cause']).endsWith('abroad')) return;
        y.homeDead += 1;
        const back = this.home.get(Number(e['id']));
        if (back !== undefined && this.w.tick - back < 10 * TICKS_PER_DAY) y.diedAfter += 1;
        const on = [...this.parties.values()].filter((p) => p.ended >= this.w.tick);
        if (on.some((p) => p.cause)) y.revengeDead += 1;
        if (on.length > 0) { if (on.some((p) => p.empty)) y.metEmptyDead += 1; else y.metFullDead += 1; }
        return;
      }
      case 'SortieLeft': { const r = row(); if (r !== undefined && e['way'] !== 'scout') r.left = this.day + 1; return; }
      case 'SortieReturned':
      case 'SortieLost': {
        const dead = (e['dead'] as EntityId[] | undefined) ?? [];
        const taken = (e['taken'] as EntityId[] | undefined) ?? [];
        y.awayDead += dead.length;
        for (const id of (e['home'] as EntityId[] | undefined) ?? []) this.home.set(id, this.w.tick);
        const s = this.reader.sent().find((x) => x.id === Number(e['sortieId']));
        const r = row();
        if (s?.order.way === 'scout' || r === undefined) return;
        const worth = Math.round(this.worth((e['takings'] as PocketTaking[] | undefined) ?? []));
        y.raids += 1;
        y.worth += worth;
        Object.assign(r, { back: this.day + 1, outcome: type === 'SortieLost' ? 'lost' : String(e['outcome']), dead: dead.length, taken: taken.length, worth });
        return;
      }
      case 'SortieCancelled': { const r = row(); if (r !== undefined && r.back === undefined && r.left === undefined) r.outcome = `cancelled:${String(e['why'])}`; return; }
      case 'CaptiveHeld': y.taken += 1; return;
      case 'CaptiveReturned': y.back += 1; return;
      case 'CaptiveLost': y.lostForGood += 1; return;
      case 'GraveWalkerCame': y.walkers += 1; return;
      case 'BeastArrived': y.beasts += 1; return;
      case 'CaravanArrived': y.caravans += 1; return;
      case 'CaravanLost': y.caravansLost += 1; return;
      default:
    }
  }

  /** The last deaths of the hall as they were told of, and the last raid: for a thing found in a dead hand. */
  trace(): string {
    const last = this.reader.sent().at(-1);
    return `${this.deaths.join('\n')}\n${JSON.stringify(last, (k, v: unknown) => (k === 'input' || k === 'result' || k === 'film' ? undefined : v))}`;
  }

  stop(): void {
    this.unsub();
    if (this.day % DAYS_PER_YEAR === 0 && this.figures.years.length < this.day / DAYS_PER_YEAR) this.close();
    const add = (r: Record<string, number>, k: string): void => { r[k] = (r[k] ?? 0) + 1; };
    const { heard, empty, reach } = this.figures.left;
    for (const p of this.reader.seen()) { add(heard, p.known === 'rumoured' ? 'rumour' : p.kind); if (p.empty !== undefined) add(empty, p.kind); }
    const system = this.w.game.world.scheduler.byId('27') as unknown as { inReach(): readonly PlaceInReach[] };
    for (const p of system.inReach()) if (!this.reader.place(placeKey(p))) add(reach, p.kind);
    this.figures.held = this.reader.held().length;
  }
}
