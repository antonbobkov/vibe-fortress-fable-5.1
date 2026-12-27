/**
 * What the unmeasured rows of the tuning tables do in a hall (reports/audits/2026-12-27-the-unmeasured.md), read only: how often each
 * kind of event comes in each year, the telling of the rare ones, every infection from its first day to its end, every death, and what
 * comes up out of a cavern.
 */
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { World } from '@core/world';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { INSPIRE_MIN_LEVEL } from '@systems/dwarves/constants';
import { MAKING_SKILLS } from '@systems/dwarves/inspiration';
import type { TerrainReader } from '@systems/terrain';
import { cavernOver } from '@systems/terrain/api';

/** The rare ones, told with their fields. */
const TOLD = /^(Guest|Traveller|Inspiration|Artifact(?!Hums)|Monster|AnimalLostNerve|Cavern|Deep|Grove|Restless|Revenant|Mist|Bog|Mere|Barrow|Grave|Raid|AmbushSprung|ThiefEscaped|Captain|Beast(?!Engaged|WentUnder|iary)|YardLost|Immig|CaravanArrived|CaravanLost|OreNoticed|FarShore|Vein|WhimJudged|MidwinterFeast|Lingered|LaidToRest|HartSeen|Herd|FlierSwooped|PlaceSacked|SortieReturned|Reprisal|GoblinsQuiet|PerilRose|LockPicked|Ladder|Engine(?!Shot)|TunnelBroke|Powder(?!Spoiled)|Rockgnaw|Ram|Legendary|Vault|Pyre(?!Watched)|SulkHappened|Hearth(?!V)|Embers|Bonecaller|Raised|BestiaryEntry|HeraldGathered|CreatureCaged|DwarfBecameAdult|HabitDone|GrudgeStruck|RemainsBuried|LightningStrike|ConstructionCollapsed)/;
const MASTERWORK = 5;
const QUIET = new Set(['EntitiesMoved']);

export interface Infection { id: number; day: number; cleaned?: number; ended?: number; how?: 'cured' | 'died' | 'other'; wounds: number; medics: number; cure: number; buckets: number }
export interface Visit { species: string; cavern: number; day: number; hits: number; kills: number }
export interface YearLook { year: number; pop: number; renown: number; masters: number; best: number; open: number[]; wealth: number; fine: number[]; crafts: Record<string, CraftLook>; quality: number[]; made: Record<string, MadeLook>; plainMade: number; stock: Record<string, number[]> }
/** T-1814: one craft of the benches in one year: the three best levels in it, the jobs done, by how many, how many of them by the one who did most, and the ticks from a job's making to its first taking, on the mean. */
export interface CraftLook { best: number[]; jobs: number; hands: number; top: number; wait: number; name: string }
/** T-1818: what was made in a year of one skill and one kind of thing (`cooking|food/meal/easy`), of recipes whose work has a quality: how many by quality, their worth by quality, and how many by the maker's level then. */
export interface MadeLook { q: number[]; worth: number[]; level: number[] }
/** T-1818: a caravan as it stands at the depot: what all its goods cost, and what it gives for the hall's free things by kind, the best 30 meals in full and the rest at half. */
export interface CaravanLook { day: number; civ: string; goods: number; ours: Record<string, number> }
export interface WatchFigures {
  from: number; to: number; pop0: number;
  counts: Record<string, number[]>;
  told: [number, string, Record<string, unknown>][];
  infections: Infection[];
  deaths: [number, string, string][];
  visits: Visit[];
  openDays: number[];
  years: YearLook[];
  /** The jobs done in each season, all and at the benches; at its end how many dwarves there were, and how many of them had level 7, 8, 9, 10 and 12 or more in a making skill. */
  seasons: [number, number, number, ...number[]][];
  caravans: CaravanLook[];
  trades: [number, number, number][];
  /** T-1818: at each season's end the mean mood, the dwarves in each tier, and what the thoughts of meals and masterworks give a dwarf on the mean. */
  moods: { day: number; mood: number; tiers: number[]; thoughts: Record<string, number> }[];
  wreck: { day: number; purpose: string; left: Record<string, number>; total: number; percent: number }[];
}

const dayOf = (tick: number): number => Math.round((tick / TICKS_PER_DAY + 1) * 100) / 100;

export class UnmeasuredWatch {
  readonly figures: WatchFigures;
  private readonly ill = new Map<EntityId, Infection>();
  private readonly hitBy = new Map<EntityId, string>();
  private readonly out = new Map<EntityId, Visit & { back: number }>();
  /** T-1814: the open bench jobs by id with their craft, and what each has done of each craft this year. */
  private readonly craftOf = new Map<number, string>();
  private readonly waited = new Map<string, [number, number]>();
  private readonly done = new Map<string, Map<EntityId, number>>();
  private quality: number[] = [0, 0, 0, 0, 0, 0];
  private made: Record<string, MadeLook> = {};
  private plainMade = 0;
  private caravan = '';
  private moodSeason = -1;
  private readonly unsub: () => void;
  private last = -Infinity;
  private lookedYear: number;

  constructor(private readonly world: World, private readonly registry: Registry) {
    const tick = world.calendar.tick;
    this.lookedYear = Math.floor(tick / TICKS_PER_DAY / DAYS_PER_YEAR);
    this.figures = { from: dayOf(tick), to: 0, pop0: this.folk().length, counts: {}, told: [], infections: [], deaths: [], visits: [], openDays: [0, 0, 0], years: [], seasons: [], caravans: [], trades: [], moods: [], wreck: [] };
    this.unsub = world.onEvents((batch) => { for (const e of batch) this.see(e); });
  }

  folk(): EntityId[] {
    const { entities } = this.world;
    return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  }

  private stock(category: string): number { return this.world.readers.of<{ countAvailable(q: { category: string }): number }>('13').countAvailable({ category }); }

  private species(id: EntityId): string {
    return this.registry.table<{ id: string }>('creatures').byIndex(this.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? '';
  }

  private see(e: GameEvent): void {
    const { figures: f, world } = this;
    const { entities } = world;
    const type: string = e.type;
    if (QUIET.has(type)) return;
    const year = Math.floor(world.calendar.tick / TICKS_PER_DAY / DAYS_PER_YEAR);
    const row = (f.counts[type] ??= []);
    row[year] = (row[year] ?? 0) + 1;
    const day = dayOf(world.calendar.tick);
    this.seeWork(e);
    if (TOLD.test(type) && row[year] <= 400) {
      const more: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(e)) {
        if (k === 'type' || k === 'name' || k === 'tile' || k === 'tick') continue;
        if (k === 'species' && typeof v === 'number') more[k] = this.registry.table<{ id: string }>('creatures').byIndex(v)?.id;
        else if (typeof v !== 'object' || (Array.isArray(v) && v.length < 9)) more[k] = v;
      }
      if (type === 'MonsterSpawned') more['species'] = this.species(Number(e['id'] ?? (e['ids'] as number[] | undefined)?.[0] ?? 0));
      if (type === 'InspirationOffered') {
        const levels = entities.get(Number(e['dwarfId']), C.Skills)?.level ?? [];
        more['skills'] = this.registry.table<{ id: string }>('skills').ids().filter((s) => (levels[this.registry.table('skills').index(s)] ?? 0) >= INSPIRE_MIN_LEVEL);
      }
      f.told.push([day, type, more]);
    }
    if (type === 'InfectionStarted') {
      const id = Number(e['id']);
      if (entities.get(id, C.Labors) === undefined) return;
      const was = this.ill.get(id);
      if (was !== undefined) { was.wounds += 1; return; }
      const one: Infection = { id, day, wounds: 1, medics: this.folk().filter((d) => d !== id && entities.get(d, C.Body)?.conscious !== false).length,
        cure: this.stock('medical/brightleaf') + this.stock('medical/salve'), buckets: this.stock('container/bucket') };
      this.ill.set(id, one);
      f.infections.push(one);
    } else if (type === 'TreatmentDone' && e['kind'] === 'clean_wound') {
      const one = this.ill.get(Number(e['patientId']));
      if (one !== undefined) one.cleaned ??= day;
    } else if (type === 'InfectionCured') {
      // Cured when no wound of it is infected any more.
      const id = Number(e['id']);
      const one = this.ill.get(id);
      if (one !== undefined && entities.get(id, C.Body)?.parts.every((p) => p.wounds.every((w) => !w.infected)) === true) { one.ended = day; one.how = 'cured'; this.ill.delete(id); }
    } else if (type === 'AttackResolved' && e['outcome'] === 'hit') {
      const [by, on] = [Number(e['attackerId']), Number(e['defenderId'])];
      if (entities.get(on, C.Labors) === undefined) return;
      this.hitBy.set(on, this.species(by));
      const v = this.out.get(by);
      if (v !== undefined) v.hits += 1;
    } else if (type === 'CreatureDied') {
      const id = Number(e['id']);
      const kind = this.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
      if (kind !== 'dwarf' || e['faction'] !== 'fortress') return;
      f.deaths.push([day, String(e['cause']), this.hitBy.get(id) ?? '']);
      const one = this.ill.get(id);
      if (one !== undefined) { one.ended = day; one.how = e['cause'] === 'infection' ? 'died' : 'other'; this.ill.delete(id); }
      const v = this.out.get(Number(e['killerId'] ?? 0));
      if (v !== undefined) v.kills += 1;
    } else if (type === 'RaidShutOut') {
      const P = entities.get(Number(e['partyId']), C.Party);
      if (P?.wreck !== undefined) f.wreck.push({ day, purpose: P.purpose, left: { ...P.wreck.left }, total: P.wreck.total, percent: P.purpose === 'siege' ? 60 : 35 });
    }
  }

  private seeWork(e: GameEvent): void {
    const { figures: f, world } = this;
    const jobs = world.readers.of<{ peek(id: number): { createdTick: number; claimedTick: number; data: Record<string, unknown> } | undefined }>('11');
    const id = Number(e['jobId']);
    if (e.type === 'JobCreated' && e['jobType'] === 'craft') {
      const skill = jobs.peek(id)?.data['skill'];
      if (typeof skill === 'string') this.craftOf.set(id, skill);
    } else if (e.type === 'JobClaimed' && this.craftOf.has(id)) {
      const job = jobs.peek(id);
      const w = this.waited.get(this.craftOf.get(id) as string) ?? [0, 0];
      if (job !== undefined) this.waited.set(this.craftOf.get(id) as string, [w[0] + job.claimedTick - job.createdTick, w[1] + 1]);
    } else if (e.type === 'JobCancelled') this.craftOf.delete(id);
    else if (e.type === 'ItemCrafted') { const q = Number(e['quality']); this.quality[q] = (this.quality[q] ?? 0) + 1; this.seeMade(e, q); }
    else if (e.type === 'TradeCompleted' && typeof e['givenValue'] === 'number') f.trades.push([dayOf(world.calendar.tick), Math.round(e['givenValue']), Math.round(Number(e['receivedValue']))]);
    else if (e.type === 'JobCompleted') {
      const season = Math.floor(world.calendar.tick / TICKS_PER_DAY / 28);
      const row = (f.seasons[season] ??= [0, 0, 0]);
      row[0] += 1;
      const skill = this.craftOf.get(id);
      if (skill === undefined) return;
      row[1] += 1;
      this.craftOf.delete(id);
      const by = this.done.get(skill) ?? new Map<EntityId, number>();
      const who = Number(e['workerId']);
      by.set(who, (by.get(who) ?? 0) + 1);
      this.done.set(skill, by);
    }
  }

  private kindOf(id: EntityId): string { return this.registry.table<{ id: string; category?: string }>('items').byIndex(this.world.entities.get(id, C.Item)?.type ?? -1)?.category ?? ''; }

  private seeMade(e: GameEvent, q: number): void {
    const recipe = this.registry.table<{ id: string; skill: string; quality?: boolean }>('recipes').byId(String(e['recipeId']));
    if (recipe?.quality !== true) { this.plainMade += 1; return; }
    const id = Number(e['itemId']);
    const look = (this.made[`${recipe.skill}|${this.kindOf(id)}`] ??= { q: [0, 0, 0, 0, 0, 0], worth: [0, 0, 0, 0, 0, 0], level: [] });
    const level = this.world.entities.get(Number(e['crafterId']), C.Skills)?.level[this.registry.table('skills').index(recipe.skill)] ?? 0;
    look.q[q] = (look.q[q] ?? 0) + 1;
    if (this.world.entities.alive(id)) look.worth[q] = Math.round((look.worth[q] ?? 0) + this.world.readers.of<{ value(i: EntityId): number }>('13').value(id));
    for (let l = look.level.length; l <= level; l += 1) look.level.push(0);
    look.level[level] = (look.level[level] ?? 0) + 1;
  }

  /** The hall's own things by the first part of their kind; `free` leaves out what is installed, owned, worn or carried. */
  private ours(free: boolean): EntityId[] {
    const { entities } = this.world;
    return entities.with(C.Item).filter((id) => {
      const it = entities.get(id, C.Item);
      if (it === undefined || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) return false;
      return !free || ((it.flags & (ItemFlag.Installed | ItemFlag.Owned)) === 0 && it.ownerId === 0 && it.carriedBy === 0);
    });
  }

  private seeCaravan(): void {
    const { world, figures: f } = this;
    if (!world.readers.has('20')) return;
    const trade = world.readers.of<{ activeCaravan(): { civ: string; state: string } | null; merchantItems(): readonly EntityId[]; price(civ: string, id: EntityId): number; valuation(civ: string, id: EntityId): number }>('20');
    const here = trade.activeCaravan();
    if (here === null) { this.caravan = ''; return; }
    const goods = trade.merchantItems();
    if (this.caravan === here.civ || goods.length === 0) return;
    this.caravan = here.civ;
    const ours: Record<string, number> = {};
    const meals: number[] = [];
    for (const id of this.ours(true)) {
      const kind = this.kindOf(id);
      const worth = trade.valuation(here.civ, id);
      if (kind.startsWith('food/meal')) { const n = world.entities.get(id, C.Item)?.count ?? 1; for (let k = 0; k < n; k += 1) meals.push(worth / n); continue; }
      const top = kind.split('/')[0] ?? '';
      ours[top] = Math.round((ours[top] ?? 0) + worth);
    }
    ours['meals'] = Math.round(meals.sort((a, b) => b - a).reduce((sum, v, k) => sum + (k < 30 ? v : v / 2), 0));
    f.caravans.push({ day: dayOf(world.calendar.tick), civ: here.civ, goods: Math.round(goods.reduce((sum, id) => sum + trade.price(here.civ, id), 0)), ours });
  }

  private seeMoods(): void {
    const { world, figures: f } = this;
    const morale = world.readers.of<{ mood(id: EntityId): number; tier(id: EntityId): number; thoughts(id: EntityId): { id: string; value: number }[] }>('15');
    const folk = this.folk();
    if (folk.length === 0) return;
    const tiers = [0, 0, 0, 0, 0];
    const thoughts: Record<string, number> = {};
    let sum = 0;
    for (const id of folk) {
      sum += morale.mood(id);
      const tier = morale.tier(id);
      tiers[tier] = (tiers[tier] ?? 0) + 1;
      for (const t of morale.thoughts(id)) if (/^ate_|masterwork|made_fine/.test(t.id)) thoughts[t.id] = (thoughts[t.id] ?? 0) + t.value / folk.length;
    }
    for (const k of Object.keys(thoughts)) thoughts[k] = Math.round((thoughts[k] ?? 0) * 100) / 100;
    f.moods.push({ day: dayOf(world.calendar.tick), mood: Math.round((sum / folk.length) * 10) / 10, tiers, thoughts });
  }

  private crafts(folk: readonly EntityId[]): Record<string, CraftLook> {
    const table = this.registry.table<{ id: string }>('skills');
    const out: Record<string, CraftLook> = {};
    for (const [skill, by] of [...this.done].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const k = table.index(skill);
      const best = folk.map((id) => this.world.entities.get(id, C.Skills)?.level[k] ?? 0).sort((a, b) => b - a).slice(0, 3);
      const [most, top] = [...by].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
      const [ticks, n] = this.waited.get(skill) ?? [0, 0];
      out[skill] = { best, jobs: [...by.values()].reduce((a, b) => a + b, 0), hands: by.size, top, wait: n === 0 ? 0 : Math.round(ticks / n), name: this.world.entities.get(most, C.Creature)?.name ?? '' };
    }
    this.done.clear();
    this.waited.clear();
    return out;
  }

  /** Called often; looks once an hour or so. */
  sample(): void {
    const { world, figures: f } = this;
    const { tick } = world.calendar;
    if (tick - this.last < 50) return;
    const since = Number.isFinite(this.last) ? (tick - this.last) / TICKS_PER_DAY : 0;
    this.last = tick;
    const { entities, map } = world;
    const terrain = world.readers.of<TerrainReader>('03');
    for (const n of [1, 2, 3]) if (terrain.cavernOpen(n)) f.openDays[n - 1] = (f.openDays[n - 1] ?? 0) + since;
    for (const id of entities.with(C.Hostile)) {
      const H = entities.get(id, C.Hostile);
      const p = entities.get(id, C.Position);
      if (H?.role !== 'cavern_monster' || H.home !== undefined || p === undefined || !entities.alive(id)) continue;
      const was = this.out.get(id);
      if (cavernOver(map, map.index(p.x, p.y, p.z)) !== 0) { if (was !== undefined && was.back === 0) was.back = tick; continue; }
      // Half a day at home between two visits of one creature.
      if (was !== undefined && (was.back === 0 || tick - was.back < TICKS_PER_DAY / 2)) { was.back = 0; continue; }
      const visit = { species: this.species(id), cavern: 0, day: dayOf(tick), hits: 0, kills: 0, back: 0 };
      this.out.set(id, visit);
      f.visits.push(visit);
    }
    this.seeCaravan();
    // Twice a season: on its 14th day and its 27th.
    const half = Math.floor((Math.floor(tick / TICKS_PER_DAY) + 1) / 14);
    if (half !== this.moodSeason) { this.moodSeason = half; this.seeMoods(); }
    const season = f.seasons[Math.floor(tick / TICKS_PER_DAY / 28)];
    if (season !== undefined && Math.floor(tick / TICKS_PER_DAY) % 28 > 24) {
      const levels = this.makers(this.folk());
      season.splice(2, season.length, levels.length, ...[7, 8, 9, 10, 12].map((l) => levels.filter((x) => x >= l).length));
    }
    const year = Math.floor(tick / TICKS_PER_DAY / DAYS_PER_YEAR);
    if (year !== this.lookedYear) { this.look(this.lookedYear + 1); this.lookedYear = year; }
  }

  /** Each one's level in his best making skill. */
  private makers(folk: readonly EntityId[]): number[] {
    const table = this.registry.table<{ id: string }>('skills');
    const making = MAKING_SKILLS.map((s) => table.index(s));
    return folk.map((id) => Math.max(0, ...making.map((s) => this.world.entities.get(id, C.Skills)?.level[s] ?? 0)));
  }

  private look(year: number): void {
    const { world, figures: f } = this;
    const folk = this.folk();
    const best = this.makers(folk);
    // What a maker would come for (28): the hall's masterworks by worth, the finest first.
    const items = world.readers.of<{ wealth(): number; value(id: EntityId): number }>('13');
    const fine = world.entities.with(C.Item).filter((id) => world.entities.get(id, C.Item)?.quality === MASTERWORK).map((id) => Math.round(items.value(id))).sort((a, b) => b - a).slice(0, 12);
    f.years.push({
      year, pop: folk.length, renown: Math.round(world.readers.of<{ renown(): number }>('18').renown()), masters: best.filter((l) => l >= INSPIRE_MIN_LEVEL).length, best: Math.max(0, ...best),
      open: f.openDays.map((d) => Math.round(d)), wealth: Math.round(items.wealth()), fine, crafts: this.crafts(folk), quality: this.quality, made: this.made, plainMade: this.plainMade, stock: this.stockLook(),
    });
    this.quality = [0, 0, 0, 0, 0, 0];
    this.made = {};
    this.plainMade = 0;
  }

  /** T-1818: what the hall's things are worth by the first two parts of their kind, by quality. */
  private stockLook(): Record<string, number[]> {
    const items = this.world.readers.of<{ value(id: EntityId): number }>('13');
    const out: Record<string, number[]> = {};
    for (const id of this.ours(false)) {
      const row = (out[this.kindOf(id).split('/').slice(0, 2).join('/')] ??= [0, 0, 0, 0, 0, 0]);
      const q = this.world.entities.get(id, C.Item)?.quality ?? 1;
      row[q] = Math.round((row[q] ?? 0) + items.value(id));
    }
    return out;
  }

  stop(): WatchFigures {
    this.unsub();
    this.figures.to = dayOf(this.world.calendar.tick);
    this.look(this.lookedYear + 1);
    return this.figures;
  }
}

/** Every question put to the player, answered with a yes: what the simplest player does. */
export function sayYes(world: World): { run(): void; stop(): void } {
  const todo: Record<string, unknown>[] = [];
  const stop = world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'MidwinterOffered') todo.push({ type: 'AnswerMidwinter', answer: 'yes' });
      else if (e.type === 'TravellerOffered') todo.push({ type: 'AnswerTraveller', answer: 'yes' });
      else if (e.type === 'GuestCame') todo.push({ type: 'AnswerGuest', answer: 'yes' });
      else if (e.type === 'RaidersOffer') todo.push({ type: 'AnswerRaiders', partyId: e['partyId'], answer: 'yes' });
      else if (e.type === 'InspirationOffered') todo.push({ type: 'AnswerInspiration', inspirationId: e['inspirationId'], answer: 'yes' });
    }
  });
  return { stop, run: () => { for (const c of todo.splice(0)) world.applyCommand(c as never); } };
}
