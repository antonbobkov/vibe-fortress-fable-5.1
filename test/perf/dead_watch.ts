/**
 * T-1495: what the unquiet dead do to a sweep's seed, read only: it changes nothing in the timeline.
 * Once a day it looks at every dwarf's mood and positive thoughts (the mean, the share of dwarf-days at
 * `POSITIVE_CAP`, each positive thought's mean, and the same mood reckoned again without the thoughts of
 * the remembered dead, 10 § Mourning), and it counts the jobs done, the wakes and visits, the lingerers
 * with their nights of work, the mist nights and the raisings.
 */
import { C } from '@core/components';
import { MOOD_BASELINE, MOOD_MIN, TICKS_PER_DAY } from '@core/constants';
import { HEARTH_TIER_BONUS, MOOD_NEEDS_MET_FLOOR, NEED_PRESSURE_CAP, NEGATIVE_CAP, POSITIVE_CAP } from '@systems/morale/mood';
import type { MoraleReader } from '@systems/morale/reader';
import { NEED_PRESSURE_THOUGHTS } from '@systems/morale/standing';
import { personalityBase } from '@systems/morale/thoughts';
import type { BuildingsReader } from '@systems/buildings';
import { TileFlag } from '@core/map3d';
import type { TerrainReader } from '@systems/terrain';
import type { WeatherReader } from '@systems/weather';
import type { JobsReader } from '@systems/jobs';
import type { TestWorld } from '../scenarios/test-world';

/** What part A gives beyond the 8 of a friend's burial, which was there before it. */
const MOURNING = new Set(['ancestors_near', 'kept_the_wake', 'sat_with_the_dead', 'night_of_names']);
const PLAIN_BURIAL = 8;

export interface DeadFigures {
  dwarfDays: number;
  /** Sums over the dwarf-days: divide by `dwarfDays`. */
  mood: number;
  /** The mood by the formula, with all thoughts and without the remembered dead's. */
  reckoned: number;
  reckonedWithout: number;
  atCap: number;
  atCapWithout: number;
  positive: Record<string, number>;
  negative: Record<string, number>;
  /** Mean mood by day (index: day − 1), rounded to a tenth. */
  byDay: number[];
  jobs: number;
  jobsByType: Record<string, number>;
  /** The day a tomb first had ancestors in it, and the dwarf-days any did. */
  ancestorsFrom: number | null;
  wakes: number;
  wakeCame: number;
  visits: number;
  buried: Record<string, number>;
  lingered: { day: number; body: string; wish: string }[];
  laidToRest: { by: string; days: number }[];
  /** Lingerer-days, and the habits done by row; the most nights one lingerer worked. */
  lingererDays: number;
  habits: Record<string, number>;
  mostNights: number;
  seen: number;
  risings: Record<string, number>;
  mist: Record<string, number>;
  raised: number;
  raisedDwarves: number;
  risenFell: number;
  /** Trace only: each mist night, each dwarf the drowned hurt, each dwarf's death. */
  nightLog: number[][];
  hitLog: Record<string, unknown>[];
  deathLog: Record<string, unknown>[];
  mereAt: number[] | null;
  gateAt: number[] | null;
  wagonAt: number[] | null;
  /** Trace only: each mist night's walk (`walks`), and the work of every night ([day, dwarves, jobs done, ticks above calm, other hostile parties, mist]). */
  walks: Record<string, unknown>[];
  nightWork: number[][];
  /** Dwarves killed by what species. */
  killers: Record<string, number>;
}

export class DeadWatch {
  readonly figures: DeadFigures = {
    dwarfDays: 0, mood: 0, reckoned: 0, reckonedWithout: 0, atCap: 0, atCapWithout: 0, positive: {}, negative: {}, byDay: [], jobs: 0, jobsByType: {},
    ancestorsFrom: null, wakes: 0, wakeCame: 0, visits: 0, buried: {}, lingered: [], laidToRest: [], lingererDays: 0, habits: {}, mostNights: 0, seen: 0,
    risings: {}, mist: {}, raised: 0, raisedDwarves: 0, risenFell: 0, killers: {}, nightLog: [], hitLog: [], deathLog: [], mereAt: null, gateAt: null, wagonAt: null, walks: [], nightWork: [],
  };
  private day = -1;
  private readonly hitBy = new Map<number, Record<string, unknown>>();
  private readonly nights = new Map<number, Set<number>>();
  private readonly unsub: () => void;

  private warned = false;
  private walk: Record<string, unknown> | null = null;
  private dark: { day: number; jobs: number; alert: number; others: number; mist: number } | null = null;
  private looked = 0;

  constructor(private readonly w: TestWorld, private readonly gate: { x: number; y: number; z: number } | null = null) {
    const f = this.figures;
    const add = (r: Record<string, number>, k: string, n = 1): void => { r[k] = (r[k] ?? 0) + n; };
    const where = (t: number): Record<string, unknown> => (t < 0 ? {} : { at: [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)], out: w.map.hasFlag(t, TileFlag.Outdoor) });
    const tileOf = (id: number): number => { const p = w.game.world.entities.get(id, C.Position); return p === undefined ? -1 : w.map.index(p.x, p.y, p.z); };
    const mere = w.readers.has('03') ? w.readers.of<TerrainReader>('03').mere?.() ?? null : null;
    if (mere !== null && mere.tiles.length > 0) { const t = mere.tiles[mere.tiles.length >> 1] as number; f.mereAt = [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)]; }
    f.gateAt = gate === null ? null : [gate.x, gate.y, gate.z];
    const wagon = w.game.arrival?.wagon;
    f.wagonAt = wagon === undefined || wagon === null ? null : [wagon.x, wagon.y, wagon.z];
    this.looked = w.tick;
    const creatures = w.game.registry.table<{ id: string }>('creatures');
    this.unsub = w.game.world.onEvents((events) => {
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      for (const e of events) {
        const type: string = e.type;
        switch (type) {
          case 'JobCompleted': f.jobs += 1; add(f.jobsByType, String(e['jobType'])); break;
          case 'WakeHeld': f.wakes += 1; f.wakeCame += Number(e['came']); break;
          case 'SatWithTheDead': f.visits += 1; break;
          case 'Buried': add(f.buried, Number(e['coffinId']) === 0 ? 'slab' : String(e['tombTier'])); break;
          case 'Lingered': f.lingered.push({ day, body: String(e['body']), wish: String(e['wish']) }); break;
          case 'LaidToRest': f.laidToRest.push({ by: String(e['by']), days: Number(e['days']) }); break;
          case 'HabitDone': {
            add(f.habits, String(e['habit']));
            const id = Number(e['id']);
            const nights = this.nights.get(id) ?? new Set();
            nights.add(day);
            this.nights.set(id, nights);
            f.mostNights = Math.max(f.mostNights, nights.size);
            break;
          }
          case 'LingererSeen': f.seen += 1; break;
          case 'RestlessRose': this.walk = { tick: w.tick, count: Number(e['count']), warned: this.warned, toGate: 9999, toDwarf: 9999, toDwarfAny: 9999, near14: null, inside: 0, met: 0, trail: [], ends: [] }; this.warned = false; f.walks.push(this.walk); if (this.dark !== null) this.dark.mist = 1; f.nightLog.push([w.tick, Number(e['count'])]); add(f.risings, String(e['rising'] ?? 'restless_dead'), Number(e['count'])); add(f.mist, `nights:${String(e['rising'] ?? 'restless_dead')}`); break;
          case 'MistGathering': this.warned = true; break;
          case 'MistPassed': add(f.mist, `passed:${String(e['reason'])}`); break;
          case 'BogBodySurfaced': add(f.mist, 'surfaced'); break;
          case 'MereQuiet': f.mist['quietDay'] = day; add(f.mist, 'mereBuried', Number(e['buried'])); break;
          case 'Raised': f.raised += 1; if (Number(e['dwarfId'] ?? 0) !== 0) f.raisedDwarves += 1; break;
          case 'RisenFell': f.risenFell += 1; break;
          case 'DamageDealt': {
            const ents = w.game.world.entities;
            const by = ents.get(Number(e['attackerId']), C.Creature)?.species;
            const who = Number(e['defenderId']);
            if (by === undefined || creatures.byIndex(by)?.id !== 'drowned_dead' || ents.get(who, C.Creature)?.faction !== 'fortress' || creatures.byIndex(ents.get(who, C.Creature)?.species ?? 0)?.id !== 'dwarf') break;
            if (this.walk !== null) this.walk['met'] = Number(this.walk['met']) + 1;
            const was = this.hitBy.get(who);
            if (was !== undefined && w.tick - Number(was['last']) < 300) { was['last'] = w.tick; was['hits'] = Number(was['hits']) + 1; break; }
            const jobs = w.readers.of<JobsReader>('11');
            const job = jobs.forWorker(who);
            const hit: Record<string, unknown> = { tick: w.tick, last: w.tick, hits: 1, id: who, job: job === undefined ? null : jobs.typeOf(job.id), ...this.fight(who), soldier: ents.has(who, C.Soldier),
              ...where(tileOf(who)), alert: w.game.world.fortress.alert };
            this.hitBy.set(who, hit);
            f.hitLog.push(hit);
            break;
          }
          case 'CreatureDied':
            if (e['faction'] === 'fortress' && creatures.byIndex(Number(e['species']))?.id === 'dwarf') {
              f.deathLog.push({ tick: w.tick, id: e['id'], cause: e['cause'], untreated: e['untreated'], by: typeof e['killerSpecies'] === 'number' ? creatures.byIndex(e['killerSpecies'])?.id : null,
                drowned: this.hitBy.get(Number(e['id'])) ?? null, ...where(Number(e['tile'] ?? -1)) });
              add(f.killers, typeof e['killerSpecies'] === 'number' ? creatures.byIndex(e['killerSpecies'])?.id ?? '?' : String(e['cause']));
            }
            break;
          default:
        }
      }
    });
  }

  /** Trace only: every look of the script, the night's walkers, how near they are, and the night's work. */
  night(): void {
    const { w, figures: f } = this;
    const ents = w.game.world.entities;
    const [rise, set] = w.readers.of<WeatherReader>('06').daylightHours();
    const hour = w.game.world.calendar.hour;
    const dark = hour >= set || hour < rise;
    const since = w.tick - this.looked;
    this.looked = w.tick;
    if (dark && this.dark === null) this.dark = { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, jobs: f.jobs, alert: 0, others: 0, mist: this.walk === null ? 0 : 1 };
    else if (!dark && this.dark !== null) {
      const pop = ents.with(C.Labors).filter((id) => ents.get(id, C.Creature)?.faction === 'fortress').length;
      f.nightWork.push([this.dark.day, pop, f.jobs - this.dark.jobs, this.dark.alert, this.dark.others, this.dark.mist]);
      this.dark = null;
      this.walk = null;
    }
    if (this.dark !== null) {
      if (w.game.world.fortress.alert !== 'calm') this.dark.alert += since;
      this.dark.others = Math.max(this.dark.others, ents.with(C.Party).filter((id) => ents.get(id, C.Party)?.purpose !== 'restless').length);
    }
    const walk = this.walk;
    if (walk === null) return;
    const creatures = w.game.registry.table<{ id: string }>('creatures');
    const kind = (id: number): string => creatures.byIndex(ents.get(id, C.Creature)?.species ?? 0)?.id ?? '?';
    const dead = ents.with(C.Hostile).filter((id) => kind(id) === 'drowned_dead' && ents.has(id, C.Position));
    const dwarves = ents.with(C.Labors).flatMap((id) => { const q = ents.get(id, C.Position); return q === undefined || ents.get(id, C.Creature)?.faction !== 'fortress' ? [] : [q]; });
    const ends: unknown[] = [];
    for (const id of dead) {
      const p = ents.get(id, C.Position)!;
      const far = (q: { x: number; y: number }): number => Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y));
      if (this.gate !== null) {
        const g = far(this.gate);
        walk['toGate'] = Math.min(Number(walk['toGate']), g);
        if (g <= 14 && walk['near14'] === null) walk['near14'] = w.tick - Number(walk['tick']);
      }
      for (const q of dwarves) {
        walk['toDwarfAny'] = Math.min(Number(walk['toDwarfAny']), far(q));
        if (Math.abs(q.z - p.z) <= 2) walk['toDwarf'] = Math.min(Number(walk['toDwarf']), far(q));
      }
      if (!w.map.hasFlag(w.map.index(p.x, p.y, p.z), TileFlag.Outdoor)) walk['inside'] = Number(walk['inside']) + 1;
      const party = ents.get(ents.get(id, C.Hostile)?.partyId ?? 0, C.Party);
      const at = (t: number): number[] => (t <= 0 ? [] : [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)]);
      const q = party === undefined ? undefined : ents.get(party.goalEntity, C.Position);
      const from = w.map.index(p.x, p.y, p.z);
      const near = (limit: number): number[] => (q === undefined ? [] : at(w.readers.pathing.nearestReachable(from, w.map.index(q.x, q.y, q.z), 'walker', limit)));
      ends.push([id, p.x, p.y, p.z, party?.state ?? '-', party?.goalUnreachable === true ? 1 : 0, ...(process.env['TRACE_GOAL'] === '1' && party !== undefined ? [party.leaderId === id ? 'leads' : '', 'goal', at(party.goalTile), 'quarry', kind(party.goalEntity), q === undefined ? [] : [q.x, q.y, q.z], '3000', near(3000), '60000', near(60000), 'idle', party.goalIdleSince === undefined ? -1 : w.tick - party.goalIdleSince] : [])]);
    }
    // How those inside bear with them at the door: [looks, dwarves inside, of them in flight, dwarves outside in flight].
    if (Number(walk['toGate']) <= 5 && ends.length > 0) {
      const door = (walk['door'] ??= [0, 0, 0, 0]) as number[];
      door[0]! += 1;
      for (const id of ents.with(C.Labors)) {
        const q = ents.get(id, C.Position);
        if (q === undefined || ents.get(id, C.Creature)?.faction !== 'fortress') continue;
        const flees = ents.get(id, C.Brain)?.behavior === 'flee';
        if (w.map.hasFlag(w.map.index(q.x, q.y, q.z), TileFlag.Outdoor)) door[3]! += flees ? 1 : 0;
        else { door[1]! += 1; door[2]! += flees ? 1 : 0; }
      }
    }
    const trail = walk['trail'] as unknown[];
    if (ends.length > 0 && w.tick - Number(walk['tick']) >= trail.length * 100) trail.push(ends);
    if (ends.length > 0) walk['ends'] = ends;
    walk['out'] = Math.max(Number(walk['out'] ?? 0), dwarves.filter((q) => w.map.hasFlag(w.map.index(q.x, q.y, q.z), TileFlag.Outdoor)).length);
  }

  /** Trace only: who stands within six tiles of a dwarf, and what it bears. */
  private fight(who: number): Record<string, unknown> {
    const ents = this.w.game.world.entities;
    const creatures = this.w.game.registry.table<{ id: string }>('creatures');
    const items = this.w.game.registry.table<{ id: string }>('items');
    const materials = this.w.game.registry.table<{ id: string }>('materials');
    const p = ents.get(who, C.Position);
    const near = ents.with(C.Creature).filter((id) => { const q = ents.get(id, C.Position); return p !== undefined && q !== undefined && id !== who && q.z === p.z && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= 6; });
    const kind = (id: number): string => creatures.byIndex(ents.get(id, C.Creature)?.species ?? 0)?.id ?? '?';
    const thing = (id: number): string => { const i = ents.get(id, C.Item); return i === undefined ? '-' : `${materials.byIndex(i.material)?.id} ${items.byIndex(i.type)?.id}`; };
    const e = ents.get(who, C.Equipment);
    return { mates: near.filter((id) => kind(id) === 'dwarf' && ents.has(id, C.Soldier)).length, foes: near.filter((id) => kind(id) === 'drowned_dead').length, weapon: e === undefined ? '-' : thing(e.weapon), armor: e === undefined ? [] : Object.values(e.armor).filter((i) => i !== 0).map(thing) };
  }

  /** The first look of each day. */
  sample(): void {
    const { w, figures: f } = this;
    const day = Math.floor(w.tick / TICKS_PER_DAY);
    if (day === this.day) return;
    this.day = day;
    const ents = w.game.world.entities;
    const morale = w.readers.of<MoraleReader>('15');
    const buildings = w.readers.of<BuildingsReader>('14');
    const hearth = buildings.hearthHallTier() * HEARTH_TIER_BONUS;
    f.lingererDays += ents.with(C.Lingering).length;
    if (f.ancestorsFrom === null && (buildings.ancestorTier?.() ?? null) !== null) f.ancestorsFrom = day + 1;
    let sum = 0;
    let n = 0;
    for (const id of ents.with(C.Labors)) {
      if (ents.get(id, C.Creature)?.faction !== 'fortress') continue;
      n += 1;
      sum += morale.mood(id);
      const base = MOOD_BASELINE + hearth + personalityBase(w.game.registry, ents.get(id, C.Personality)?.traits ?? []);
      let up = 0, mourned = 0, down = 0, need = 0;
      for (const t of morale.thoughts(id)) {
        if (t.value > 0) {
          up += t.value;
          f.positive[t.id] = (f.positive[t.id] ?? 0) + t.value;
          if (MOURNING.has(t.id)) mourned += t.value;
          else if (t.id === 'buried_friend') mourned += Math.max(0, t.value - PLAIN_BURIAL);
        } else {
          down -= t.value;
          f.negative[t.id] = (f.negative[t.id] ?? 0) + t.value;
          if (NEED_PRESSURE_THOUGHTS.has(t.id)) need -= t.value;
        }
      }
      const pressure = Math.floor(Math.min(NEED_PRESSURE_CAP, need));
      const mood = (positives: number): number =>
        Math.max(MOOD_MIN, Math.min(100, Math.max(base + Math.min(POSITIVE_CAP, positives) - Math.min(NEGATIVE_CAP, down) - pressure, MOOD_NEEDS_MET_FLOOR - pressure)));
      f.reckoned += mood(up);
      f.reckonedWithout += mood(up - mourned);
      if (up >= POSITIVE_CAP) f.atCap += 1;
      if (up - mourned >= POSITIVE_CAP) f.atCapWithout += 1;
    }
    f.dwarfDays += n;
    f.mood += sum;
    f.byDay[day] = n === 0 ? -1 : Math.round((sum / n) * 10) / 10;
  }

  stop(): void {
    this.unsub();
  }
}
