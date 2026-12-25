/** What `loose_ends_probe.test.ts` reads of a game, tick by tick; it writes nothing to the world and draws nothing. */

import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { FluidType, TileKind } from '@core/map3d';
import type { AnimalsSystem } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsSystem } from '@systems/jobs';
import { effortRequired } from '@systems/jobs/assign';
import type { Job } from '@systems/jobs/state';
import type { TestWorld } from '../scenarios/test-world';

/** Constructions unbuilt at once that make a line of wall. */
const LINE_MIN = 8;
/** Ticks between two looks at who could build. */
const LOOK = 25;
const HOUR = 50;

interface Stint { job: number; type: string; worker: number; from: number; delivered: number; effort: number; phases: Record<string, number>; returns: number }
interface JobLog { type: string; first: number; claims: number; wasted: number; wastedTicks: number; returns: number; ends: Record<string, number>; phases: Record<string, number> }
interface Tally { stints: number; ticks: number; wasted: number; wastedTicks: number }

const bump = (r: Record<string, number>, k: string, n = 1): void => { r[k] = (r[k] ?? 0) + n; };

export class LooseEndsWatch {
  private readonly stints = new Map<number, Stint>();
  private readonly logs = new Map<number, JobLog>();
  private readonly lastState = new Map<number, string>();
  private readonly ends: Record<string, Tally> = {};
  private readonly worst: { job: number; day: number; how: string; log: JobLog }[] = [];
  private readonly doneByType: Record<string, { n: number; ticks: number; phases: Record<string, number> }> = {};

  private line = { looks: 0, unbuilt: 0, open: 0, held: 0, blocked: {} as Record<string, number>, hands: {} as Record<string, number>, handsOpen: {} as Record<string, number>, wallsDone: 0, looksOpenUnheld: 0 };
  private readonly spans: { from: number; to: number; most: number; done: number; builders: number; looks: number }[] = [];

  private readonly social: Record<string, { hours: number; sum: number; want: number; mark: number; high: number; talks: number; purpose: number }> = {};
  private readonly socialWeeks: Record<string, { weeks: number; bad: number }> = {};
  private readonly weekOf = new Map<number, { sum: number; n: number }>();
  /** By band, for a dwarf at 75 or more: what it does. */
  private readonly lonelyDoing: Record<string, Record<string, number>> = {};

  private readonly species = new Map<number, string>();
  private readonly arrivals: Record<string, number> = {};
  private readonly acts: Record<string, number> = {};
  private readonly deaths: { day: number; cause: string; by: string; last: string }[] = [];
  private readonly lastHurt = new Map<number, string>();
  private readonly herds: { day: number; species: string; how: string; count: number; told: string }[] = [];
  private readonly trodden: { day: number; amount: number }[] = [];
  private readonly passages: { day: number; when: string; count: number }[] = [];
  private readonly dams: { day: number; n: number; at: string; wetBefore: number; wetAfter: number; joinedBefore: number; joinedAfter: number; shut: boolean; row: number }[] = [];
  private readonly damTiles = new Map<number, { day: number; joined: boolean }>();
  private readonly crossers: Record<string, number> = {};
  /** The war parties that came, and of them those with a member on a dam tile; `apart`: on one whose banks no other way joined. */
  private readonly parties = new Set<number>();
  private readonly partiesOnDam = new Set<number>();
  private readonly partiesApart = new Set<number>();
  private readonly daily: { wet: number; dams: number; thirst85: number; ms: number; msMax: number; cross: number; drink: number; water: number; pop: number }[] = [];
  private msSum = 0;
  private msMax = 0;
  private thirst85 = 0;
  private waterDrunk = 0;
  private drunk = 0;
  private wet = -1;
  private regions = -1;

  constructor(private readonly w: TestWorld) {
    const world = w.game.world;
    const step = world.step;
    const before = (): number => performance.now();
    const after = (from: number): void => {
      const ms = performance.now() - from;
      this.msSum += ms;
      this.msMax = Math.max(this.msMax, ms);
      this.look();
    };
    world.step = function timed(this: typeof world): void {
      const from = before();
      step.call(this);
      after(from);
    };
    world.onEvents((events) => {
      // A sit's talk is told after the sit, in the same batch.
      const who = new Set(events.filter((e) => e.type === 'Talked').flatMap((e) => [Number(e['a']), Number(e['b'])]));
      if (who.size > 0) this.talkedNow = { tick: this.w.tick, who };
      for (const e of events) this.event(e as unknown as Record<string, unknown> & { type: string });
    });
  }

  private get board(): JobsSystem['board'] { return (this.w.game.world.scheduler.byId('11') as JobsSystem).board; }

  private ids(): number[] {
    const { entities } = this.w.game.world;
    return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  }

  dwarves(): number { return this.ids().length; }

  private day(): number { return Math.floor(this.w.tick / TICKS_PER_DAY) + 1; }

  private typeOf(job: Job): string {
    return job.target.kind === 'building' ? this.w.readers.of<BuildingsReader>('14').get(job.target.ref)?.typeId ?? '?' : '?';
  }

  private readonly delivered = (job: Job): number => job.inputs.reduce((n, i) => n + i.delivered.length, 0);
  private readonly effort = (job: Job): number => (typeof job.data['effort'] === 'number' ? job.data['effort'] : 0);

  private log(job: Job): JobLog {
    let l = this.logs.get(job.id);
    if (l === undefined) this.logs.set(job.id, l = { type: this.typeOf(job), first: this.w.tick, claims: 0, wasted: 0, wastedTicks: 0, returns: 0, ends: {}, phases: {} });
    return l;
  }

  private end(s: Stint, how: string, job: Job | undefined): void {
    const ticks = this.w.tick - s.from;
    const l = this.logs.get(s.job);
    const useful = how === 'done' || (job !== undefined && (this.delivered(job) > s.delivered || this.effort(job) > s.effort));
    const t = (this.ends[how] ??= { stints: 0, ticks: 0, wasted: 0, wastedTicks: 0 });
    t.stints += 1;
    t.ticks += ticks;
    if (!useful) { t.wasted += 1; t.wastedTicks += ticks; }
    if (l !== undefined) {
      bump(l.ends, how);
      l.returns += s.returns;
      if (!useful) { l.wasted += 1; l.wastedTicks += ticks; }
      for (const [k, n] of Object.entries(s.phases)) bump(l.phases, k, n);
    }
    this.stints.delete(s.job);
  }

  private finish(id: number, how: string): void {
    const s = this.stints.get(id);
    if (s !== undefined) this.end(s, how, undefined);
    const l = this.logs.get(id);
    if (l !== undefined) {
      if (l.wasted >= 3 || l.returns >= 2 || l.wastedTicks >= 600) this.worst.push({ job: id, day: this.day(), how, log: l });
      if (how === 'done') {
        const d = (this.doneByType[l.type] ??= { n: 0, ticks: 0, phases: {} });
        d.n += 1;
        d.ticks += this.w.tick - l.first;
        for (const [k, n] of Object.entries(l.phases)) bump(d.phases, k, n);
      }
    }
    this.logs.delete(id);
    this.lastState.delete(id);
  }

  private doing(id: number): string {
    const { entities } = this.w.game.world;
    const b = entities.get(id, C.Brain);
    if (entities.has(id, C.Patient)) return 'patient';
    if (b?.behavior !== 'work') return `${b?.behavior ?? '?'}${b?.behavior === 'need' ? `:${b.activity}` : ''}`;
    const job = this.board.jobs.get(entities.get(id, C.Worker)?.jobId ?? 0);
    return job === undefined ? 'work:none' : `work:${this.board.typeId(job)}`;
  }

  private look(): void {
    const { w } = this;
    const { entities } = w.game.world;
    const now = w.tick;
    const board = this.board;
    let unbuilt = 0;
    const hourly = now % LOOK === 0;
    let open = 0, held = 0;
    const blocked: Record<string, number> = {};
    for (const job of board.jobs.values()) {
      if (board.typeId(job) !== 'build') continue;
      const s = this.stints.get(job.id);
      if (hourly && ['wall', 'fortification', 'floor', 'paved_floor'].includes(this.log(job).type)) {
        unbuilt += 1;
        if (job.workerId !== 0) held += 1;
        else if (job.state === 'blocked') bump(blocked, job.blockedReason ?? '?');
        else open += 1;
      }
      if (s !== undefined && job.workerId !== s.worker) {
        const why = job.state === 'blocked' ? `blocked:${job.blockedReason ?? '?'}` : `left:${this.doing(s.worker)}`;
        this.end(s, why, job);
      }
      if (job.workerId === 0) { this.lastState.set(job.id, job.state); continue; }
      let mine = this.stints.get(job.id);
      if (mine === undefined) {
        const l = this.log(job);
        l.claims += 1;
        mine = { job: job.id, type: l.type, worker: job.workerId, from: now, delivered: this.delivered(job), effort: this.effort(job), phases: {}, returns: 0 };
        this.stints.set(job.id, mine);
      }
      if (this.lastState.get(job.id) === 'working' && job.state === 'travelling') mine.returns += 1;
      this.lastState.set(job.id, job.state);
      const behavior = entities.get(job.workerId, C.Brain)?.behavior;
      const carrying = board.workerOf(job.workerId).carrying !== 0;
      const ready = job.state === 'working' && this.effort(job) >= effortRequired(Number(job.data['buildTicks'] ?? 0) * 100 + Number(job.data['clearTicks'] ?? 0) * 100);
      if (ready && behavior === 'work') this.waitLook(job);
      bump(mine.phases, behavior !== 'work' ? `away:${behavior ?? '?'}` : job.state === 'fetching' ? (carrying ? 'carry' : 'fetch') : ready ? 'wait' : job.state);
    }
    if (hourly) this.lineLook(unbuilt, open, held, blocked);
    if (now % HOUR === 0) this.hour();
    for (const id of this.w.game.world.entities.with(C.Hostile)) this.parties.add(this.w.game.world.entities.get(id, C.Hostile)?.partyId ?? 0);
    if (this.damTiles.size > 0) this.damLook();
  }

  /** Who stands on the tiles of a wall whose work is done, by tick, and the longest such waits. */
  private readonly waits: Record<string, number> = {};
  private readonly waitOf = new Map<number, { day: number; tick: number; type: string; ticks: number; who: Record<string, number> }>();

  private waitLook(job: Job): void {
    const { entities } = this.w.game.world;
    const b = job.target.kind === 'building' ? this.w.readers.of<BuildingsReader>('14').get(job.target.ref) : undefined;
    if (b === undefined) return;
    const on = b.footprint.flatMap((t) => this.w.readers.entities.at(t)).filter((id) => entities.has(id, C.Creature));
    const names = on.map((id) => {
      if (id === job.workerId) return 'its own builder';
      if (!entities.has(id, C.Labors)) return `${this.species.get(id) ?? '?'}`;
      const own = this.board.jobs.get(entities.get(id, C.Worker)?.jobId ?? 0);
      const done = own !== undefined && own.state === 'working' && this.board.typeId(own) === 'build' && this.effort(own) >= effortRequired(Number(own.data['buildTicks'] ?? 0) * 100 + Number(own.data['clearTicks'] ?? 0) * 100);
      const mutual = done && own.target.kind === 'building' && (this.w.readers.of<BuildingsReader>('14').get(own.target.ref)?.footprint.includes(this.at(job.workerId)) ?? false);
      return `${this.doing(id)}${own !== undefined ? `/${own.state}` : ''}${mutual ? ' MUTUAL' : done ? ' waiting too' : ''}`;
    });
    const w = this.waitOf.get(job.id) ?? { day: this.day(), tick: this.w.tick, type: this.typeOf(job), ticks: 0, who: {} };
    w.ticks += 1;
    const who = names.length === 0 ? 'nobody' : names.sort().join('+');
    bump(w.who, who);
    bump(this.waits, who);
    this.waitOf.set(job.id, w);
  }

  private lineLook(unbuilt: number, open: number, held: number, blocked: Record<string, number>): void {
    const last = this.spans[this.spans.length - 1];
    if (unbuilt < LINE_MIN) { if (last !== undefined && last.to === 0) last.to = this.w.tick; return; }
    let span = last !== undefined && last.to === 0 ? last : undefined;
    if (span === undefined) this.spans.push(span = { from: this.w.tick, to: 0, most: 0, done: 0, builders: 0, looks: 0 });
    span.most = Math.max(span.most, unbuilt);
    const board = this.board;
    const labor = board.laborOf('construction');
    const L = this.line;
    L.looks += 1; L.unbuilt += unbuilt; L.open += open; L.held += held;
    for (const [k, n] of Object.entries(blocked)) bump(L.blocked, k, n);
    if (open > 0) L.looksOpenUnheld += 1;
    const hands = this.ids().filter((id) => board.laborEnabled(id, labor));
    span.looks += 1;
    span.builders += hands.length;
    for (const id of hands) {
      const what = this.doing(id);
      bump(L.hands, what);
      if (open > 0) bump(L.handsOpen, what);
    }
  }

  /** The size of the hall, and whether it has a hearth hall to sit in. */
  private band(n: number): string {
    const hall = this.w.readers.of<BuildingsReader>('14').hearthHallTiles().length > 0;
    return `${n < 7 ? '1-6' : n <= 12 ? '7-12' : n <= 24 ? '13-24' : '25+'}${hall ? '' : ' no hall'}`;
  }

  /** The hall errands of dwarves with a social want, by band: with a talk by the end of the sit, or alone. */
  private readonly sits: Record<string, { met: number; alone: number }> = {};
  private talkedNow = { tick: -1, who: new Set<number>() };

  private sat(id: number): void {
    const n = this.w.game.world.entities.get(id, C.Needs);
    if (n === undefined || !this.w.readers.of<BuildingsReader>('14').hearthHallTiles().includes(this.at(id))) return;
    const met = this.talkedNow.tick === this.w.tick && this.talkedNow.who.has(id);
    if (!met && n.social < 50) return;
    const s = (this.sits[this.band(this.dwarves())] ??= { met: 0, alone: 0 });
    if (met) s.met += 1; else s.alone += 1;
  }

  private at(id: number): number {
    const p = this.w.game.world.entities.get(id, C.Position);
    return p === undefined ? -1 : this.w.map.index(p.x, p.y, p.z);
  }

  private hour(): void {
    const { entities } = this.w.game.world;
    const ids = this.ids();
    const band = this.band(ids.length);
    const s = (this.social[band] ??= { hours: 0, sum: 0, want: 0, mark: 0, high: 0, talks: 0, purpose: 0 });
    for (const id of ids) {
      const n = entities.get(id, C.Needs);
      if (n === undefined) continue;
      s.hours += 1; s.sum += n.social;
      if (n.social >= 50) s.want += 1;
      if (n.social >= 75) { s.mark += 1; bump(this.lonelyDoing[band] ??= {}, this.doing(id)); }
      if (n.social >= 90) s.high += 1;
      if (n.thirst >= 85) this.thirst85 += 1;
      const wk = this.weekOf.get(id) ?? { sum: 0, n: 0 };
      wk.sum += n.social; wk.n += 1;
      if (wk.n >= 24 * 7) {
        const b = (this.socialWeeks[band] ??= { weeks: 0, bad: 0 });
        b.weeks += 1;
        if (wk.sum / wk.n >= 60) b.bad += 1;
        this.weekOf.delete(id);
      } else this.weekOf.set(id, wk);
    }
    for (const id of entities.with(C.Creature)) {
      const c = entities.get(id, C.Creature)!;
      if (!this.species.has(id)) this.species.set(id, `${String(this.w.game.registry.table<{ id: string }>('creatures').byIndex(c.species)?.id)}/${c.faction}`);
    }
    if (this.w.tick % TICKS_PER_DAY === 0) this.dayEnd(ids.length);
  }

  /** The brook's wet tiles on the surface, and the walker regions of 60 tiles and more that the surface is in. */
  private brook(): { wet: number; regions: number } {
    const { map, readers } = this.w;
    let wet = 0;
    const size = new Map<number, number>();
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
      const z = map.columnSurfaceZ(x, y);
      if (z < 0) continue;
      const i = map.index(x, y, z);
      if (map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === FluidType.Water) wet += 1;
      const l = readers.pathing.labelOf(i, 'walker');
      if (l !== 0) size.set(l, (size.get(l) ?? 0) + 1);
    }
    return { wet, regions: [...size.values()].filter((n) => n >= 60).length };
  }

  private dayEnd(pop: number): void {
    const b = this.brook();
    this.wet = b.wet;
    this.regions = b.regions;
    const { entities } = this.w.game.world;
    let cross = 0;
    for (const id of entities.with(C.Wild)) if (this.species.get(id)?.startsWith('saiga') === true && entities.alive(id)) cross += 1;
    this.daily.push({ wet: b.wet, dams: this.damTiles.size, thirst85: this.thirst85, ms: this.msSum / TICKS_PER_DAY, msMax: this.msMax, cross, drink: this.drunk, water: this.waterDrunk, pop });
    this.msSum = 0; this.msMax = 0; this.thirst85 = 0; this.drunk = 0; this.waterDrunk = 0;
    const standing = (this.w.game.world.scheduler.byId('08') as AnimalsSystem).works.dams;
    for (const t of [...this.damTiles.keys()]) if (!standing.has(t)) this.damTiles.delete(t);
  }

  /** Who walks over a dam, and whether its banks were one region before it. */
  private damLook(): void {
    const { entities } = this.w.game.world;
    for (const [t, d] of this.damTiles) {
      for (const at of [t, this.w.map.above(t)]) {
        if (at < 0) continue;
        for (const id of this.w.readers.entities.at(at)) {
          const c = entities.get(id, C.Creature);
          const party = entities.get(id, C.Hostile)?.partyId ?? 0;
          if (party !== 0) { this.partiesOnDam.add(party); if (!d.joined) this.partiesApart.add(party); }
          if (c !== undefined) bump(this.crossers, `${d.joined ? 'joined' : 'apart'}:${this.species.get(id) ?? c.faction}`);
        }
      }
    }
  }

  private event(e: Record<string, unknown> & { type: string }): void {
    const day = this.day();
    const { map } = this.w;
    if (e.type === 'JobCompleted' && e['jobType'] === 'build') {
      this.finish(Number(e['jobId']), 'done');
      this.line.wallsDone += 1;
      const span = this.spans[this.spans.length - 1];
      if (span !== undefined && span.to === 0) span.done += 1;
    } else if (e.type === 'JobCancelled' && e['jobType'] === 'build') this.finish(Number(e['jobId']), `cancelled:${String(e['reason'])}`);
    else if (e.type === 'Sat') this.sat(Number(e['id']));
    else if (e.type === 'Talked') { const n = this.dwarves(); const s = this.social[this.band(n)]; if (s !== undefined) s.talks += 1; }
    else if (e.type === 'AnimalSpawned') bump(this.arrivals, String(e['species']));
    else if (e.type === 'DrankWater') { this.waterDrunk += 1; this.drunk += 1; }
    else if (e.type === 'DrankAlcohol') this.drunk += 1;
    else if (e.type === 'HabitActed') {
      bump(this.acts, `${String(e['species'])}:${String(e['act'])}`);
      if (e['act'] === 'dam') {
        const t = map.below(Number(e['tile'])); // the bed
        const wetBefore = this.wet, joinedBefore = this.regions;
        const works = (this.w.game.world.scheduler.byId('08') as AnimalsSystem).works.tiles({ map, readers: this.w.readers });
        const shut = works.get(t) === true;
        const b = this.brook();
        this.dams.push({ day, n: Number(e['count']), at: `${map.xOf(t)},${map.yOf(t)},${map.zOf(t)}`, wetBefore, wetAfter: b.wet, joinedBefore, joinedAfter: b.regions, shut, row: [...works].filter(([i, s]) => s && map.kindAt(i) === TileKind.Floor).length });
        this.damTiles.set(t, { day, joined: joinedBefore <= b.regions });
        // The tile that shuts the row joins the banks for the others too.
        if (shut) for (const [i, d] of this.damTiles) if (works.get(i) === true) this.damTiles.set(i, { ...d, joined: joinedBefore <= b.regions });
      }
    } else if (e.type === 'HerdMoved') this.herds.push({ day, species: String(e['species']), how: String(e['how']), count: Number(e['count']), told: String(e['told']) });
    else if (e.type === 'HerdPassage') this.passages.push({ day, when: String(e['when']), count: Number(e['count']) });
    else if (e.type === 'DamageDealt') {
      const id = Number(e['defenderId']);
      if (!this.w.game.world.entities.has(id, C.Labors)) return;
      const by = this.species.get(Number(e['attackerId'])) ?? `#${String(e['attackerId'])}`;
      this.lastHurt.set(id, `${by}:${String(e['damageType'])}`);
      if (e['weaponId'] === 0 && e['damageType'] === 'blunt' && /aurochs|musk_ox|bison|rhino/.test(by)) this.trodden.push({ day, amount: Number(e['amount']) });
    } else if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && this.w.game.registry.table('creatures').index('dwarf') === e['species']) {
      this.deaths.push({ day, cause: String(e['cause']), by: this.species.get(Number(e['killerId'])) ?? String(e['killerId'] ?? 0), last: this.lastHurt.get(Number(e['id'])) ?? '-' });
    }
  }

  figures(): Record<string, unknown> {
    for (const [id, l] of this.logs) if (l.wasted >= 3 || l.returns >= 2 || l.wastedTicks >= 600) this.worst.push({ job: id, day: this.day(), how: 'still', log: l });
    this.worst.sort((a, b) => b.log.wastedTicks - a.log.wastedTicks || b.log.wasted - a.log.wasted);
    return {
      pop: this.dwarves(),
      build: { ends: this.ends, done: this.doneByType, returns: this.worst.filter((x) => x.log.returns >= 2).length, worstCount: this.worst.length, worst: this.worst.slice(0, 25) },
      waits: { by: this.waits, longest: [...this.waitOf.values()].sort((a, b) => b.ticks - a.ticks).slice(0, 20), over50: [...this.waitOf.values()].filter((x) => x.ticks > 50).length },
      line: this.line, spans: this.spans,
      social: this.social, socialWeeks: this.socialWeeks, lonelyDoing: this.lonelyDoing, sits: this.sits,
      arrivals: this.arrivals, acts: this.acts, deaths: this.deaths, herds: this.herds, trodden: this.trodden, passages: this.passages, dams: this.dams, crossers: this.crossers,
      parties: { came: [...this.parties].filter((p) => p !== 0).length, onDam: this.partiesOnDam.size, onDamApart: this.partiesApart.size },
      daily: this.daily.map((d) => [d.wet, d.dams, d.thirst85, Number(d.ms.toFixed(3)), Number(d.msMax.toFixed(1)), d.cross, d.drink, d.water, d.pop]),
    };
  }
}
