/**
 * The newest-rules sweep of 2026-12-25 (T-1603 to T-1625): what those rules touch in a three-year hall, read
 * only: it changes nothing in the timeline. When newcomers came and what became of them, who each dead dwarf was
 * and how long it had lain hurt, what the dwarves did, the jobs left standing, food and drink at each season's end,
 * the ghosts and how long each stayed, strays into friends and guests, and who moved while unconscious.
 */
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TestWorld } from '../scenarios/test-world';
import type { CombatReader } from '@systems/combat/reader';

export interface RulesDeath {
  day: number; tick: number; cause: string;
  /** In a squad, and on duty, when last wounded (or last looked at). */
  soldier: boolean; onDuty: boolean;
  /** Tending or carrying a patient when last wounded. */
  tending: boolean;
  medic: boolean;
  /** Ticks since it came to live here (-1: a founder). */
  since: number;
  /** Ticks from the first wound of this hurt to death, and from the last. */
  hurtFor: number; lastHurt: number;
  /** Treatments it had since the first wound; ticks it lay unconscious; ticks looked at as a patient with a need. */
  treated: number; out: number; waited: number;
  /** A foe awake within twelve tiles when it died. */
  foeNear: boolean;
  alert: string;
}

export interface SeasonEnd {
  day: number; pop: number; food: number; meals: number; drink: number; open: number; blocked: number; claimed: number;
  /** Jobs neither done nor held, by age: over two days, over ten. */
  over2: number; over10: number;
  oldest: Record<string, number>; reasons: Record<string, number>;
  patients: number; ghosts: number; spirit: number;
}

export interface RulesFigures {
  waves: { tick: number; count: number; guaranteed: boolean; ids: number[] }[];
  skipped: Record<string, number>;
  waiting: { tick: number; count: number; kind: string }[];
  raids: { tick: number; kind: string; size: number; partyId: number; ended?: number; outcome?: string }[];
  deaths: RulesDeath[];
  /** Dwarf-samples by behaviour; `work` split into with a job and without. */
  doing: Record<string, number>; samples: number;
  /** The same for the calm hours of adults that are no soldiers. */
  calm: Record<string, number>; calmSamples: number;
  seasons: SeasonEnd[];
  ghosts: { id: number; day: number; wish: string; body: string; left?: number; by?: string }[];
  names: { day: number; read: number; inHall: number; pop: number; unread: number }[];
  /** Blows and shots of the fortress that hit its own, a guest, by what was hit; and arrows loosed. */
  astray: Record<string, number>; shots: number;
  counts: Record<string, number>;
  /** Steps taken by an unconscious creature that nobody carries, by faction. */
  asleepSteps: Record<string, number>;
  /** Samples of a squad standing by somebody, and squad-samples. */
  standBy: number; squadSamples: number;
  /** Dwarf-samples hurt with a need of care, and of those with nobody caring for them. */
  needCare: number; uncared: number;
  /** Every raid's captain, the warriors of its party beside it for comparison: what it did and what became of it. */
  captains: FoeRecord[]; warriors: FoeRecord[];
  hash: string;
}

export interface FoeRecord {
  id: number; came: number; gone: number; died: boolean; by: string; weapon: string;
  blows: number; hits: number; harm: number; taken: number; hurt: number; kills: number;
  /** Looks in each state, and looks while unconscious or indoors. */
  looks: Record<string, number>; out: number; indoors: number;
}

const LOOK_TICKS = 100;
const TRACE_TICKS = 300;
const COUNTED = new Set(['CaravanArrived', 'CaravanDeparted', 'CaravanLost', 'CaravanAttacked', 'CaravanHitAstray', 'TradeCompleted', 'TradeRefused', 'SquadGaveGround', 'FightGivenUp', 'NoMedic',
  'NoDressing', 'WorkOrderCompleted', 'WhimSet', 'WhimJudged', 'InspirationOffered', 'InspirationLapsed', 'ArtifactMade', 'LingererWeek', 'WishChanged', 'Starvation', 'JobCancelled', 'JobCompleted',
  'InfectionStarted', 'LimbLost', 'TrapTriggered', 'AlertChanged', 'CreatureCaged', 'HuntKill', 'TreatmentDone', 'WakeHeld', 'SatWithTheDead', 'SulkHappened', 'MidwinterFeast']);

export class RulesWatch {
  readonly figures: RulesFigures = {
    waves: [], skipped: {}, waiting: [], raids: [], deaths: [], doing: {}, samples: 0, calm: {}, calmSamples: 0, seasons: [], ghosts: [], names: [], astray: {}, shots: 0, counts: {},
    asleepSteps: {}, standBy: 0, squadSamples: 0, needCare: 0, uncared: 0, captains: [], warriors: [], hash: '',
  };
  private last = -Infinity;
  private season = 0;
  private readonly came = new Map<EntityId, number>();
  private readonly fell = new Set<EntityId>();
  private readonly foes = new Map<EntityId, FoeRecord>();
  private readonly hurt = new Map<EntityId, { first: number; last: number; treated: number; out: number; outAt: number; waited: number; soldier: boolean; onDuty: boolean; tending: boolean; medic: boolean }>();
  private readonly unsub: () => void;

  constructor(private readonly w: TestWorld) {
    this.unsub = w.game.world.onEvents((batch) => {
      // Who falls in the very tick it stepped was awake for the step: the batch is told when the tick is over.
      this.fell.clear();
      for (const e of batch) if (e.type === 'CreatureUnconscious') this.fell.add(Number(e['id']));
      for (const e of batch) this.see(e);
    });
  }

  stop(): void { this.unsub(); this.figures.hash = this.w.hash(); }

  private hurtOf(id: EntityId): NonNullable<ReturnType<typeof this.hurt.get>> {
    let h = this.hurt.get(id);
    if (h === undefined) { h = { first: this.w.tick, last: this.w.tick, treated: 0, out: 0, outAt: -1, waited: 0, soldier: false, onDuty: false, tending: false, medic: false }; this.hurt.set(id, h); }
    return h;
  }

  private who(id: EntityId): { soldier: boolean; onDuty: boolean; tending: boolean; medic: boolean } {
    const soldier = this.w.game.world.entities.get(id, C.Soldier);
    const jobs = this.w.readers.of<JobsReader>('11');
    return { soldier: soldier !== undefined && soldier.squadId !== 0, onDuty: soldier?.onDuty === true, tending: jobs.holdsPatientCare(id), medic: jobs.laborEnabled(id, 'medicine') };
  }

  private see(e: GameEvent): void {
    const { w, figures: f } = this;
    const ents = w.game.world.entities;
    const tick = w.tick;
    const day = Math.floor(tick / TICKS_PER_DAY) + 1;
    const add = (r: Record<string, number>, k: string, n = 1): void => { r[k] = (r[k] ?? 0) + n; };
    const type: string = e.type;
    if (COUNTED.has(type)) add(f.counts, type);
    this.seeFoe(e);
    switch (type) {
      case 'EntitiesMoved':
        for (const [id] of e['moves'] as [EntityId, TileIndex, TileIndex][]) {
          if (ents.get(id, C.Body)?.conscious !== false || this.fell.has(id) || w.readers.of<JobsReader>('11').carrierOf(id) !== 0) continue;
          add(f.asleepSteps, ents.get(id, C.Creature)?.faction ?? '?');
        }
        return;
      case 'ImmigrantsArrived': {
        const ids = (e['ids'] as EntityId[] | undefined) ?? [];
        f.waves.push({ tick, count: Number(e['count'] ?? 0), guaranteed: e['guaranteed'] === true, ids: [...ids] });
        for (const id of ids) this.came.set(id, tick);
        return;
      }
      case 'ImmigrationSkipped': add(f.skipped, String(e['reason'])); return;
      case 'ImmigrantsWaiting': f.waiting.push({ tick, count: Number(e['count']), kind: String(e['kind']) }); return;
      case 'RaidArrived': f.raids.push({ tick, kind: String(e['kind']), size: Number(e['size'] ?? 0), partyId: Number(e['partyId']) }); return;
      case 'RaidEnded': { const r = f.raids.find((x) => x.partyId === Number(e['partyId']) && x.ended === undefined); if (r !== undefined) { r.ended = tick; r.outcome = String(e['outcome']); } return; }
      case 'WoundInflicted':
      case 'DamageDealt': {
        const id = Number(e['defenderId'] ?? e['id']);
        if (ents.get(id, C.Labors) === undefined || ents.get(id, C.Creature)?.faction !== 'fortress') return;
        const h = this.hurtOf(id);
        h.last = tick;
        Object.assign(h, this.who(id));
        return;
      }
      case 'TreatmentDone': { const h = this.hurt.get(Number(e['patientId'])); if (h !== undefined) h.treated += 1; return; }
      case 'CreatureUnconscious': { const h = this.hurt.get(Number(e['id'])); if (h !== undefined) h.outAt = tick; else add(f.counts, `out:${(ents.get(Number(e['id']), C.Creature)?.faction ?? '?').split(':')[0]}`); return; }
      case 'CreatureConscious': { const h = this.hurt.get(Number(e['id'])); if (h !== undefined && h.outAt >= 0) { h.out += tick - h.outAt; h.outAt = -1; } return; }
      case 'AttackResolved': {
        if (e['outcome'] !== 'hit') return;
        const by = ents.get(Number(e['attackerId']), C.Creature)?.faction;
        const at = ents.get(Number(e['defenderId']), C.Creature)?.faction ?? '';
        if (by === 'fortress' && !at.startsWith('hostile') && at !== 'wild' && at !== 'deep' && at !== '') add(f.astray, `${at}${e['aimedAt'] !== undefined ? ':astray' : ''}`);
        return;
      }
      case 'ProjectileFired': if (ents.get(Number(e['shooterId']), C.Creature)?.faction === 'fortress') f.shots += 1; return;
      case 'Lingered': f.ghosts.push({ id: Number(e['id']), day, wish: String(e['wish']), body: String(e['body']) }); return;
      case 'LaidToRest': { const g = f.ghosts.find((x) => x.id === Number(e['id']) && x.left === undefined); if (g !== undefined) { g.left = day; g.by = String(e['by']); } return; }
      case 'NamesRead': {
        const hall = new Set(w.readers.of<BuildingsReader>('14').hearthHallTiles());
        const all = w.readers.of<DwarvesReader>('10').list();
        f.names.push({ day, read: Number(e['count']), unread: Number(e['unread'] ?? 0), pop: all.length, inHall: all.filter((id) => hall.has(w.game.movement.tileOf(id))).length });
        return;
      }
      case 'CreatureDied': {
        const species = w.game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
        if (species !== 'dwarf' || e['faction'] !== 'fortress') return;
        const id = Number(e['id']);
        const h = this.hurt.get(id);
        const now = h ?? { first: tick, last: tick, treated: 0, out: 0, outAt: -1, waited: 0, ...this.who(id) };
        f.deaths.push({
          day, tick, cause: String(e['cause']), soldier: now.soldier, onDuty: now.onDuty, tending: now.tending, medic: now.medic,
          since: this.came.has(id) ? tick - (this.came.get(id) ?? 0) : -1, hurtFor: tick - now.first, lastHurt: tick - now.last, treated: now.treated,
          out: now.out + (now.outAt >= 0 ? tick - now.outAt : 0), waited: now.waited, foeNear: this.foeNear(Number(e['tile'] ?? -1)), alert: String(w.game.world.fortress.alert),
        });
        this.hurt.delete(id);
        return;
      }
      default:
    }
  }

  private seeFoe(e: GameEvent): void {
    const ents = this.w.game.world.entities;
    if (e.type === 'HostileSpawned') {
      const id = Number(e['id']);
      const species = this.w.game.registry.table<{ id: string }>('creatures').byIndex(ents.get(id, C.Creature)?.species ?? -1)?.id;
      if (species !== 'gloam_captain' && species !== 'gloam_warrior') return;
      const item = ents.get(ents.get(id, C.Equipment)?.weapon ?? 0, C.Item);
      const weapon = item === undefined ? 'none' : `${this.w.game.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '?'}:${this.w.game.registry.table<{ id: string }>('materials').byIndex(item.material)?.id ?? '?'}`;
      const rec: FoeRecord = { id, came: this.w.tick, gone: -1, died: false, by: '', weapon, blows: 0, hits: 0, harm: 0, taken: 0, hurt: 0, kills: 0, looks: {}, out: 0, indoors: 0 };
      this.foes.set(id, rec);
      (species === 'gloam_captain' ? this.figures.captains : this.figures.warriors).push(rec);
    } else if (e.type === 'AttackResolved') {
      const by = this.foes.get(Number(e['attackerId']));
      if (by !== undefined) { by.blows += 1; if (e['outcome'] === 'hit') { by.hits += 1; by.harm += Number(e['amount']); } }
      const at = this.foes.get(Number(e['defenderId']));
      if (at !== undefined) { at.taken += 1; if (e['outcome'] === 'hit') at.hurt += Number(e['amount']); }
    } else if (e.type === 'CreatureDied') {
      const dead = this.foes.get(Number(e['id']));
      if (dead !== undefined) { dead.gone = this.w.tick; dead.died = true; dead.by = `${String(e['cause'])}:${(ents.get(Number(e['killerId']), C.Creature)?.faction ?? '?').split(':')[0]}`; }
      const by = this.foes.get(Number(e['killerId']));
      if (by !== undefined && e['faction'] === 'fortress') by.kills += 1;
    }
  }

  private foeNear(tile: number): boolean {
    const m = this.w.map;
    if (tile < 0 || !m.validIndex(tile)) return false;
    const [x, y, z] = [m.xOf(tile), m.yOf(tile), m.zOf(tile)];
    const ents = this.w.game.world.entities;
    return ents.with(C.Hostile, C.Position).some((id) => {
      const p = ents.get(id, C.Position);
      return p !== undefined && p.z === z && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 12 && ents.get(id, C.Body)?.conscious !== false;
    });
  }

  /** Called at each of the script's looks; it looks itself every `LOOK_TICKS`. */
  private traced = -Infinity;

  sample(): void {
    const { w, figures: f } = this;
    // `RULES_WATCH=0`: no looks, to show by the world's hash that they change nothing.
    if (process.env['RULES_WATCH'] === '0' || w.tick - this.last < LOOK_TICKS) return;
    const passed = this.last === -Infinity ? 0 : w.tick - this.last;
    this.last = w.tick;
    const ents = w.game.world.entities;
    const jobs = w.readers.of<JobsReader>('11');
    const calm = w.game.world.fortress.alert === 'calm';
    const add = (r: Record<string, number>, k: string): void => { r[k] = (r[k] ?? 0) + 1; };
    const dwarves = w.readers.of<DwarvesReader>('10');
    for (const id of dwarves.list()) {
      if (ents.get(id, C.Creature)?.faction !== 'fortress') continue;
      const b = ents.get(id, C.Brain)?.behavior ?? '?';
      const hasJob = jobs.forWorker(id) !== undefined;
      const key = b === 'work' ? (hasJob ? 'work' : 'work:none') : b;
      add(f.doing, key);
      f.samples += 1;
      if (calm && !ents.has(id, C.Soldier) && !dwarves.isChild(id)) { add(f.calm, key); f.calmSamples += 1; }
      const needs = ents.get(id, C.Patient)?.needs ?? [];
      const h = this.hurt.get(id);
      if (needs.length > 0) {
        f.needCare += 1;
        const cared = jobs.list().some((j) => j.workerId !== 0 && j.workerId !== id && (j.target.ref === id || j.data['patientId'] === id));
        if (!cared) { f.uncared += 1; if (h !== undefined) h.waited += passed; }
      } else if (h !== undefined && (ents.get(id, C.Body)?.parts.every((p) => p.wounds.length === 0) ?? true)) this.hurt.delete(id);
    }
    for (const [id, rec] of this.foes) {
      if (rec.gone >= 0) continue;
      const h = ents.get(id, C.Hostile);
      const p = ents.get(id, C.Position);
      if (h === undefined || p === undefined) { rec.gone = w.tick; continue; }
      rec.looks[h.behaviorState] = (rec.looks[h.behaviorState] ?? 0) + 1;
      if (ents.get(id, C.Body)?.conscious === false) rec.out += 1;
      if (!w.map.hasFlag(w.map.index(p.x, p.y, p.z), TileFlag.Outdoor)) rec.indoors += 1;
    }
    if (process.env['RULES_TRACE'] === '1' && !calm && w.tick - this.traced >= TRACE_TICKS) this.trace();
    for (const id of ents.with(C.Squad)) {
      f.squadSamples += 1;
      if ((ents.get(id, C.Squad) as { standBy?: unknown } | undefined)?.standBy !== undefined) f.standBy += 1;
    }
    const season = Math.floor((w.tick + LOOK_TICKS) / (DAYS_PER_SEASON * TICKS_PER_DAY));
    if (season > this.season) { this.season = season; this.seasonEnd(); }
  }

  /**
   * `RULES_TRACE=1`: under an alert, every monster of no party that is awake and within two levels of
   * a soldier, and what each squad and its members are doing about it.
   */
  private trace(): void {
    const { w } = this;
    const ents = w.game.world.entities;
    const at = (id: number): string => { const p = ents.get(id, C.Position); return p === undefined ? '-' : `${p.x},${p.y},${p.z}`; };
    const squads = ents.with(C.Squad).map((id) => ents.get(id, C.Squad)!);
    const levels = squads.flatMap((q) => q.members).map((m) => ents.get(m, C.Position)?.z ?? -99);
    const foes = ents.with(C.Hostile).filter((id) => {
      const h = ents.get(id, C.Hostile);
      const z = ents.get(id, C.Position)?.z ?? 99;
      return h !== undefined && h.partyId === 0 && h.behaviorState !== 'asleep' && levels.some((l) => Math.abs(l - z) <= 2);
    });
    if (foes.length === 0) return;
    this.traced = w.tick;
    const combat = w.readers.of<CombatReader>('16');
    const wounds = (id: number): number => ents.get(id, C.Body)?.parts.reduce((n, p) => n + p.wounds.length, 0) ?? 0;
    console.log(`[rules_trace] t${w.tick} ${JSON.stringify({
      foes: foes.map((id) => ({ id, sp: ents.get(id, C.Creature)?.species, at: at(id), st: ents.get(id, C.Hostile)?.behaviorState, up: ents.get(id, C.Body)?.conscious, wounds: wounds(id) })),
      squads: squads.map((q) => ({ mode: q.mode, stance: q.stance, orders: q.orders.slice(0, 3), n: q.orders.length, standBy: (q as { standBy?: unknown }).standBy, muster: q.muster, cover: q.cover !== undefined,
        men: q.members.map((m) => ({ m, at: at(m), b: ents.get(m, C.Brain)?.behavior, duty: ents.get(m, C.Soldier)?.onDuty, up: ents.get(m, C.Body)?.conscious, arms: combat.weaponOf(m) !== 0,
          tg: combat.targetOf(m), wounds: wounds(m), care: ents.get(m, C.Patient)?.needs.length ?? 0 })) })),
    })}`);
  }

  /** The last look of a season. */
  private seasonEnd(): void {
    const { w, figures: f } = this;
    const ents = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const jobs = w.readers.of<JobsReader>('11');
    const types = w.game.registry.table<{ id: string }>('jobTypes');
    const s: SeasonEnd = {
      day: Math.floor(w.tick / TICKS_PER_DAY) + 1, pop: w.readers.of<DwarvesReader>('10').population(), food: items.countAvailable({ edible: true }), meals: 0, drink: items.countAvailable({ drinkable: true }),
      open: 0, blocked: 0, claimed: 0, over2: 0, over10: 0, oldest: {}, reasons: {}, patients: ents.with(C.Patient).length, ghosts: ents.with(C.Lingering).length,
      spirit: Math.round(w.readers.of<{ hallSpirit(): number }>('15').hallSpirit()),
    };
    for (const type of ['easy_meal', 'fine_meal', 'lavish_meal']) s.meals += items.available(type);
    for (const job of jobs.list()) {
      if (job.state === 'open') s.open += 1;
      else if (job.state === 'blocked') { s.blocked += 1; const r = job.blockedReason ?? '?'; s.reasons[r] = (s.reasons[r] ?? 0) + 1; } else { s.claimed += 1; continue; }
      const age = (w.tick - job.createdTick) / TICKS_PER_DAY;
      if (age > 2) s.over2 += 1;
      if (age > 10) { s.over10 += 1; const k = `${types.byIndex(job.type)?.id ?? '?'}:${job.state === 'open' ? 'open' : job.blockedReason ?? '?'}`; s.oldest[k] = (s.oldest[k] ?? 0) + 1; }
    }
    f.seasons.push(s);
  }
}
