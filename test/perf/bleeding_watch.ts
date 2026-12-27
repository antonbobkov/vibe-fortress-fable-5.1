/**
 * Every bleeding wound of a fortress dwarf from the blow to the dressing or the grave (reports/audits/2026-12-27-the-bleeding.md),
 * read only: where it lay, which foes stood by, what its bandaging waited for, what the medics did meanwhile, how long the blood gave.
 */
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { liesAsleep } from '@core/movement';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { World } from '@core/world';
import type { CombatReader } from '@systems/combat';
import { walksTo } from '@systems/combat/threats';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import type { BuildingsReader } from '@systems/buildings/reader';

export interface Bleeding {
  id: number; day: number; hour: number; soldier: boolean; alert: string; out: boolean; by: string;
  /** Percent of the blood at the first look, and the loss of a health tick at its worst. */
  blood: number; rate: number; wounds: string[]; hits: number;
  /** Ticks with a foe within ten tiles that could walk to it (or a line of fire on it), and without. */
  foes: number; quiet: number;
  /** At the start of its last quiet stretch: the blood, the loss, the ticks it still gave, the steps to the nearest medic who could go, and the dressings to be had. */
  last?: { t: number; blood: number; rate: number; left: number; steps: number; anySteps: number; dressings: number; who: string; down: boolean };
  /** In quiet: ticks by what the bandaging waited for. */
  waits: Record<string, number>;
  /** Who set out, and how often one gave it up. */
  setOut: number; gaveUp: string[]; first?: number;
  /** Of each who set out: the steps to the dressing and on to the patient, and those of the free or working dwarf who had the fewest. */
  ways: [number, number, string, string][];
  medics: number; bed: boolean; hospital: boolean;
  end?: number; how?: string;
  trace: [number, string, number, number][];
}

const dayOf = (tick: number): number => Math.round((tick / TICKS_PER_DAY + 1) * 100) / 100;
/** The readiest first. */
const READY = ['idle', 'social', 'work', 'need', 'duty_quiet', 'asleep', 'retreat', 'duty', 'march', 'flee', 'patient', 'down', 'away'];

export class BleedingWatch {
  readonly episodes: Bleeding[] = [];
  /** Dead of the hall by cause and month, and by the party that was on the map: a siege's toll. */
  readonly parties: { day: number; kind: string; size: number; dead: number; bled: number }[] = [];
  readonly told: Record<string, number> = {};
  private readonly open = new Map<EntityId, Bleeding & { start: number; worker: number; quietNow: boolean }>();
  private readonly hitBy = new Map<EntityId, string>();
  private readonly here = new Map<number, { day: number; kind: string; size: number; dead: number; bled: number }>();
  private readonly unsub: () => void;
  private last = -1;

  constructor(private readonly world: World, private readonly registry: Registry) {
    this.unsub = world.onEvents((batch) => { for (const e of batch) this.see(e); this.look(); });
  }

  private folk(): EntityId[] {
    const { entities } = this.world;
    return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  }

  private species(id: EntityId): string {
    return this.registry.table<{ id: string }>('creatures').byIndex(this.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? '';
  }

  private see(e: GameEvent): void {
    const { entities } = this.world;
    const type: string = e.type;
    if (type === 'NoDressing' || type === 'NoMedic' || type === 'PatientAdmitted') this.told[type] = (this.told[type] ?? 0) + 1;
    if (type === 'AttackResolved' && e['outcome'] === 'hit') {
      const on = Number(e['defenderId']);
      if (entities.get(on, C.Labors) !== undefined) {
        this.hitBy.set(on, this.species(Number(e['attackerId'])));
        const one = this.open.get(on);
        if (one !== undefined) one.hits += 1;
      }
    } else if (type === 'TreatmentDone' && e['kind'] === 'stop_bleeding') this.close(Number(e['patientId']), 'dressed');
    else if (type === 'RaidArrived') {
      const row = { day: dayOf(this.world.calendar.tick), kind: String(e['kind']), size: Number(e['size'] ?? e['count'] ?? 0), dead: 0, bled: 0 };
      this.here.set(Number(e['partyId']), row);
      this.parties.push(row);
    } else if (type === 'RaidEnded') this.here.delete(Number(e['partyId']));
    else if (type === 'CreatureDied') {
      const id = Number(e['id']);
      if (this.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id !== 'dwarf' || e['faction'] !== 'fortress') return;
      for (const row of this.here.values()) { row.dead += 1; if (e['cause'] === 'bled_out') row.bled += 1; }
      if (this.open.has(id)) this.close(id, String(e['cause']));
      else if (e['cause'] === 'bled_out') this.told['bled_unseen'] = (this.told['bled_unseen'] ?? 0) + 1;
      if (e['untreated'] !== undefined) this.told[`untreated:${String(e['untreated'])}`] = (this.told[`untreated:${String(e['untreated'])}`] ?? 0) + 1;
    }
  }

  private close(id: EntityId, how: string): void {
    const one = this.open.get(id);
    if (one === undefined) return;
    this.open.delete(id);
    const { start, worker: _w, quietNow: _q, ...row } = one;
    row.end = this.world.calendar.tick - start;
    row.how = how;
    if (how !== 'bled_out' && row.trace.length > 6) row.trace = row.trace.slice(-6);
    this.episodes.push(row);
  }

  private tile(id: EntityId): TileIndex {
    const p = this.world.entities.get(id, C.Position);
    return p === undefined ? -1 : this.world.map.index(p.x, p.y, p.z);
  }

  /** Whether a foe that is up and can walk to it stands within ten tiles, or a shooter has it in its line. */
  private foeBy(id: EntityId): boolean {
    const { readers, entities, map } = this.world;
    const at = this.tile(id);
    if (at < 0) return false;
    if (readers.has('19') && readers.of<{ underFire?(t: TileIndex): boolean }>('19').underFire?.(at) === true) return true;
    const combat = readers.of<CombatReader>('16');
    const p = map.unpack(at);
    for (const dz of [0, 1, -1]) {
      if (!map.inBounds(p.x, p.y, p.z + dz)) continue;
      const hit = readers.spatial.onLevel(map.index(p.x, p.y, p.z + dz), 10, 'creature').some((foe) => foe !== id && entities.alive(foe) && combat.isHostile(id, foe) &&
        entities.get(foe, C.Body)?.conscious !== false && entities.get(foe, C.Hostile)?.stealthed !== true && (entities.get(foe, C.Creature)?.cagedIn ?? 0) === 0 &&
        walksTo(readers, entities, foe, this.tile(foe), at));
      if (hit) return true;
    }
    return false;
  }

  /** The way of the one who set out, by the dressing he is to fetch, against the best way anybody free or at work had. */
  private way(one: Bleeding, id: EntityId, job: Job, medics: readonly EntityId[]): void {
    const dressing = job.inputs[0]?.reserved[0] ?? 0;
    const at = this.tile(id);
    const lies = dressing === 0 ? -1 : this.world.readers.of<ItemsReader>('13').tileOf(dressing);
    if (lies < 0) return;
    const { pathing } = this.world.readers;
    const steps = (from: TileIndex, to: TileIndex): number => { const n = from < 0 ? -1 : pathing.wayLength(from, to, 'walker'); return n < 0 ? 9999 : n; };
    const on = steps(lies, at);
    const via = (m: EntityId): number => steps(this.tile(m), lies) + on;
    const others = medics.filter((m) => m !== id && m !== job.workerId && ['idle', 'social', 'work'].includes(this.about(m))).map((m) => [via(m), this.about(m)] as const).sort((a, b) => a[0] - b[0]);
    const own = via(job.workerId);
    one.ways.push([own, Math.min(own, others[0]?.[0] ?? own), this.about(job.workerId), others[0]?.[1] ?? '']);
  }

  /** What a medic is about, in one word. */
  private about(id: EntityId): string {
    const { entities, map, readers } = this.world;
    const brain = entities.get(id, C.Brain);
    if (entities.has(id, C.Away) || !entities.has(id, C.Position)) return 'away';
    if (entities.get(id, C.Body)?.conscious === false) return 'down';
    if (entities.has(id, C.Patient)) return 'patient';
    if (liesAsleep(entities, map, id)) return 'asleep';
    if (readers.of<CombatReader>('16').onDuty(id) && brain?.behavior !== 'need') return this.foeBy(id) ? 'duty' : 'duty_quiet';
    return brain?.behavior ?? 'idle';
  }

  private look(): void {
    const { calendar, readers, entities, map } = this.world;
    const now = calendar.tick;
    if (now - this.last < 5) return;
    const since = this.last < 0 ? 0 : now - this.last;
    this.last = now;
    const jobs = readers.of<JobsReader>('11');
    const items = readers.of<ItemsReader>('13');
    let medics: EntityId[] | null = null;
    for (const id of this.folk()) {
      const body = entities.get(id, C.Body);
      if (body === undefined || !entities.has(id, C.Position)) continue;
      const wounds = body.parts.flatMap((p, k) => p.wounds.filter((w) => w.bleed > 0 && !w.bandaged).map((w) => ({ w, k })));
      const grave = wounds.filter(({ w }) => w.severity !== 'light');
      let one = this.open.get(id);
      if (grave.length === 0) { if (one !== undefined) this.close(id, 'closed'); continue; }
      const at = this.tile(id);
      const rate = wounds.reduce((n, { w }) => n + w.bleed, 0);
      const blood = Math.round((100 * body.blood) / body.maxBlood);
      if (one === undefined) {
        const buildings = readers.of<BuildingsReader>('14');
        medics ??= jobs.workersWithLabor('medicine');
        const patient = entities.get(id, C.Patient);
        one = {
          id, start: now, worker: 0, quietNow: false, day: dayOf(now), hour: Math.floor((now % TICKS_PER_DAY) / TICKS_PER_HOUR), soldier: readers.of<CombatReader>('16').onDuty(id),
          alert: readers.of<CombatReader>('16').alert(), out: readers.map.isOutdoor(at), by: this.hitBy.get(id) ?? '', blood, rate, wounds: [], hits: 0, foes: 0, quiet: 0,
          waits: {}, setOut: 0, gaveUp: [], ways: [], medics: medics.filter((m) => m !== id).length, bed: (patient?.bedId ?? 0) !== 0, hospital: buildings.zonesOfType('hospital').length > 0, trace: [],
        };
        this.open.set(id, one);
      }
      one.rate = Math.max(one.rate, rate);
      if (grave.length > one.wounds.length) one.wounds = grave.map(({ w, k }) => `${w.type}:${w.severity}:${k}`);
      const job = jobs.byKey(`stop_bleeding:${id}`);
      const foe = this.foeBy(id);
      let state: string;
      if (job === undefined || job.state === 'done' || job.state === 'cancelled') state = 'no_job';
      else if (job.workerId !== 0) state = `${job.state}`;
      else if (job.state === 'blocked') state = `blocked:${job.blockedReason ?? ''}`;
      else if (jobs.partyByPatient(id) > 0) state = 'party';
      else {
        medics ??= jobs.workersWithLabor('medicine');
        const now2 = medics.filter((m) => m !== id).map((m) => this.about(m));
        state = `open:${READY.find((r) => now2.includes(r)) ?? 'none'}`;
      }
      if (jobs.carrierOf(id) !== 0) state += '+carried';
      if (job !== undefined && job.workerId !== one.worker) {
        if (one.worker !== 0) one.gaveUp.push(`${entities.alive(one.worker) ? this.about(one.worker) : 'dead'}>${job.state}${job.blockedReason === null ? '' : `:${job.blockedReason}`}`);
        if (job.workerId !== 0) { one.setOut += 1; one.first ??= now - one.start; this.way(one, id, job, medics ??= jobs.workersWithLabor('medicine')); }
        one.worker = job.workerId;
      }
      if (foe) { one.foes += since; one.quietNow = false; }
      else {
        one.quiet += since;
        one.waits[state] = (one.waits[state] ?? 0) + since;
        if (!one.quietNow) {
          one.quietNow = true;
          medics ??= jobs.workersWithLabor('medicine');
          const steps = (m: EntityId): number => { const far = readers.pathing.wayLength(this.tile(m), at, 'walker'); return far < 0 ? 9999 : far; };
          const others = medics.filter((m) => m !== id && entities.has(m, C.Position));
          const fit = others.filter((m) => !['away', 'down', 'patient', 'duty', 'flee', 'march'].includes(this.about(m))).sort((a, b) => steps(a) - steps(b));
          one.last = {
            t: now - one.start, blood, rate, left: Math.max(0, Math.floor((5 * (body.blood - 0.2 * body.maxBlood)) / rate)), steps: fit[0] === undefined ? -1 : steps(fit[0]),
            anySteps: others.length === 0 ? -1 : Math.min(...others.map(steps)), dressings: items.countAvailable({ category: 'medical/bandage' }) + items.countAvailable({ category: 'textile/cloth' }),
            who: fit[0] === undefined ? '' : this.about(fit[0]), down: body.conscious === false,
          };
        }
      }
      const word = `${foe ? 'FOE ' : ''}${state} ${body.conscious ? entities.get(id, C.Brain)?.behavior ?? '' : 'down'}`;
      const before = one.trace[one.trace.length - 1];
      if (before?.[1] !== word && one.trace.length < 60) one.trace.push([now - one.start, word, blood, rate]);
    }
    for (const id of [...this.open.keys()]) if (!entities.alive(id) || !entities.has(id, C.Position)) this.close(id, 'gone');
    void map;
  }

  stop(): { episodes: Bleeding[]; parties: BleedingWatch['parties']; told: Record<string, number> } {
    this.unsub();
    for (const id of [...this.open.keys()]) this.close(id, 'open');
    return { episodes: this.episodes, parties: this.parties, told: this.told };
  }
}
