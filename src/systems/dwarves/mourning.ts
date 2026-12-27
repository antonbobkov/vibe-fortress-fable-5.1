/**
 * `10` § Mourning: the wake on the evening of a burial, sitting with the dead, and the Night of Names.
 */
import { dayOfSeasonOf, hourOf, seasonOf } from '@core/calendar';
import { C, type Brain } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader, Remembered } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { HealthReader } from '@systems/health';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsReader } from '@systems/threats';
import type { WeatherReader } from '@systems/weather';
import type { Activities } from './activities';
import { GRAVE_DAYLIGHT_HOURS, NAMES_READ, NAMES_WAIT_TICKS, NEED_DEFER_PRIORITY, WAKE_MAX } from './constants';
import { firstCritical } from './needs';
import type { DwarvesReader } from './reader';

const AUTUMN = 2;
const GREGARIOUS = 'gregarious';
/** The errands a wake calls a dwarf from; the others serve hunger, thirst or rest. */
const LEISURE_NEEDS: readonly string[] = ['social', 'comfort', 'joy'];
const BURY = 'bury';

/** The sunset hour of the season, or -1 without weather. */
function sunset(ctx: TickContext): number {
  return ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours()[1] : -1;
}

function conscious(ctx: TickContext, id: EntityId): boolean {
  return !ctx.readers.has('17') || ctx.readers.of<HealthReader>('17').isConscious(id);
}

export function calm(ctx: TickContext): boolean {
  return (ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').alert() : ctx.world.fortress.alert) === 'calm';
}

/** No alarm, and no battle on the map: a raid, a siege or an ambush that has sprung. */
export function quiet(ctx: TickContext): boolean {
  if (!calm(ctx)) return false;
  if (!ctx.readers.has('18')) return true;
  const threats = ctx.readers.of<ThreatsReader>('18');
  return !threats.activeParties().some((id) => {
    const party = threats.party(id);
    return party?.purpose === 'raid' || party?.purpose === 'siege' || (party?.purpose === 'ambush' && party.ambushSprung === true);
  });
}

export class Mourning {
  /** The dead buried in a coffin since the last wake, in the order of their burials (saved). */
  wake: EntityId[] = [];
  /** The dead each dwarf has sat with (saved). */
  readonly visited = new Map<EntityId, EntityId[]>();

  /** § The Night of Names: who is to read, and since when the hall gathers; null when no reading waits (saved). */
  reading: { readerId: EntityId; since: number } | null = null;

  constructor(private readonly activities: Activities, private readonly threatOf: (id: EntityId) => EntityId) {
    activities.namesWait = () => this.reading !== null;
  }

  /** `Buried`: a coffin's burial is noted for the next sunset; a slab has no wake. */
  buried(dwarfId: EntityId, coffinId: EntityId): void {
    if (coffinId !== 0 && !this.wake.includes(dwarfId)) this.wake.push(dwarfId);
  }

  forget(id: EntityId): void {
    this.visited.delete(id);
  }

  /** `HourPassed` at sunset: the wake, and on autumn's last day the Night of Names. */
  hour(ctx: TickContext, hour: number, dwarves: DwarvesReader): void {
    if (!ctx.readers.has('14') || hour !== sunset(ctx)) return;
    // Under an alert the wake waits for the next calm sunset.
    if (this.wake.length > 0 && calm(ctx)) this.holdWake(ctx, dwarves);
    if (seasonOf(ctx.tick) === AUTUMN && dayOfSeasonOf(ctx.tick) === DAYS_PER_SEASON) this.nightOfNames(ctx, dwarves);
  }

  private holdWake(ctx: TickContext, dwarves: DwarvesReader): void {
    const noted = new Set(this.wake);
    this.wake = [];
    // 14 remembers no stranger, and no one whose coffin is gone.
    const dead = ctx.readers.of<BuildingsReader>('14').remembered().filter((entry) => noted.has(entry.dwarfId));
    if (dead.length === 0) return;
    const adults = dwarves.adults();
    const friendOf = (id: EntityId): Remembered | undefined => dead.find((entry) => dwarves.isFriend(id, entry.dwarfId));
    const gregarious = ctx.registry.table('personality').index(GREGARIOUS);
    const others = adults.filter((id) => friendOf(id) === undefined && ctx.world.entities.get(id, C.Personality)?.traits.includes(gregarious) === true);
    let came = 0;
    for (const id of [...adults.filter((id) => friendOf(id) !== undefined), ...others]) {
      if (came >= WAKE_MAX) break;
      if (this.mayMourn(ctx, id, dwarves) && this.callToWake(ctx, id, (friendOf(id) ?? dead[0] as Remembered).name)) came += 1;
    }
    if (came > 0) ctx.emit({ type: 'WakeHeld', dwarfIds: dead.map((entry) => entry.dwarfId), names: dead.map((entry) => entry.name), came });
  }

  /** § Mourning: who a wake leaves alone: a soldier on duty, a dwarf in danger, hurt, in want, or at work that will not wait. */
  private mayMourn(ctx: TickContext, id: EntityId, dwarves: DwarvesReader): boolean {
    if (ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').onDuty(id)) return false;
    return this.well(ctx, id, dwarves) && this.atLeisure(ctx, id) && this.workWaits(ctx, id, false);
  }

  /** Up, in no danger, no patient and in no pressing want. */
  private well(ctx: TickContext, id: EntityId, dwarves: DwarvesReader): boolean {
    if (!conscious(ctx, id) || this.threatOf(id) !== 0 || dwarves.avoidsFire(id)) return false;
    if (ctx.readers.has('17') && ctx.readers.of<HealthReader>('17').isPatient(id)) return false;
    const needs = ctx.world.entities.get(id, C.Needs);
    return needs !== undefined && firstCritical(needs) === null;
  }

  /** Idle, at work, or on an errand for company or comfort. */
  private atLeisure(ctx: TickContext, id: EntityId): boolean {
    const brain = ctx.world.entities.get(id, C.Brain);
    if (brain?.behavior === 'need' || brain?.behavior === 'social') {
      const plan = this.activities.plans.get(id);
      if (plan !== undefined && !LEISURE_NEEDS.includes(plan.need)) return false;
    } else if (brain?.behavior !== 'idle' && brain?.behavior !== 'work') return false;
    return true;
  }

  /** The work in hand may be broken off; for the feast (`feast`) the player's own first and second priority too, but never a patient's care. */
  private workWaits(ctx: TickContext, id: EntityId, feast: boolean): boolean {
    if (!ctx.readers.has('11')) return true;
    const jobs = ctx.readers.of<JobsReader>('11');
    // One waiting for 11's answer would be handed a job it then leaves standing.
    if (jobs.isQueued(id)) return false;
    const job = jobs.forWorker(id);
    if (job === undefined) return true;
    const type = ctx.registry.table<{ id: string; interruptible?: boolean }>('jobTypes').byIndex(job.type);
    return type?.interruptible === true && type.id !== BURY && (feast || job.priority > NEED_DEFER_PRIORITY) && !jobs.holdsPatientCare(id);
  }

  private callToWake(ctx: TickContext, id: EntityId, name: string): boolean {
    return this.callAway(ctx, id, (next) => this.activities.startHallErrand(ctx, id, next, undefined, name));
  }

  /** § The midwinter feast: calls a dwarf from its work, its rounds, its leisure or its way to bed; whether it set out. */
  call(ctx: TickContext, id: EntityId, dwarves: DwarvesReader, start: (next: Brain) => boolean): boolean {
    const free = ctx.world.entities.get(id, C.Brain)?.behavior === 'duty' || this.toBed(id) || this.atLeisure(ctx, id);
    return free && this.mayComeNow(ctx, id, dwarves) && this.callAway(ctx, id, start);
  }

  /** § The midwinter feast: whether nothing about a dwarf that is choosing what to do keeps it from the table. */
  mayComeNow(ctx: TickContext, id: EntityId, dwarves: DwarvesReader): boolean {
    return this.well(ctx, id, dwarves) && this.workWaits(ctx, id, true);
  }

  /** On the way to bed and not there yet. */
  private toBed(id: EntityId): boolean {
    const plan = this.activities.plans.get(id);
    return plan?.need === 'rest' && plan.phase === 'travel';
  }

  private callAway(ctx: TickContext, id: EntityId, start: (next: Brain) => boolean): boolean {
    const entities = ctx.world.entities;
    const brain = entities.get(id, C.Brain);
    if (brain === undefined || !this.activities.canStartHallErrand(ctx, id)) return false;
    this.activities.cancel(ctx, id);
    if ((entities.get(id, C.Worker)?.jobId ?? 0) !== 0) ctx.jobs.interrupt(id, true);
    ctx.world.services.movement?.stopWalking(id);
    const next = { ...(entities.get(id, C.Brain) ?? brain) };
    const set = start(next);
    entities.add(id, C.Brain, next);
    return set;
  }

  /** Autumn's last sunset. Under a `calm` alert the hall comes to the hearth and the reading waits for its reader; under any other it is read there and then. */
  private nightOfNames(ctx: TickContext, dwarves: DwarvesReader): void {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    if (buildings.remembered().length === 0 || buildings.get(buildings.hearth())?.state !== 'built') return;
    const readerId = calm(ctx) ? this.readers(ctx, dwarves).find((id) => this.atWake(id) || this.callToNames(ctx, id, dwarves)) : undefined;
    if (readerId === undefined) { this.readNames(ctx, dwarves, []); return; }
    this.reading = { readerId, since: ctx.tick };
    const adults = dwarves.adults().filter((id) => id !== readerId && !this.atWake(id));
    const dead = buildings.remembered();
    const friend = (id: EntityId): boolean => dead.some((entry) => dwarves.isFriend(id, entry.dwarfId));
    const gregarious = ctx.registry.table('personality').index(GREGARIOUS);
    // Whom a wake would call, and then whoever has no work in hand: the night is the whole hall's.
    const rank = (id: EntityId): number => friend(id) ? 0 : ctx.world.entities.get(id, C.Personality)?.traits.includes(gregarious) === true ? 1
      : (ctx.world.entities.get(id, C.Worker)?.jobId ?? 0) === 0 ? 2 : 3;
    let came = 0;
    for (const [, id] of adults.map((id) => [rank(id), id] as const).filter(([r]) => r < 3).sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      if (came >= WAKE_MAX) break;
      if (this.callToNames(ctx, id, dwarves)) came += 1;
    }
  }

  /** Who may read, the first choice first: the Thane, then the oldest (the lowest id of equals), of the conscious. */
  readers(ctx: TickContext, dwarves: DwarvesReader): EntityId[] {
    const thane = dwarves.holder('thane');
    const age = (id: EntityId): number => ctx.world.entities.get(id, C.Creature)?.ageTicks ?? 0;
    const rest = dwarves.adults().filter((id) => id !== thane).sort((a, b) => age(b) - age(a) || a - b);
    return [...(thane === 0 ? [] : [thane]), ...rest].filter((id) => ctx.world.entities.alive(id) && !ctx.world.entities.has(id, C.Away) && conscious(ctx, id));
  }

  /** One at this evening's wake is in the hall already, and stays where it sits. */
  private atWake(id: EntityId): boolean {
    return this.activities.plans.get(id)?.wake !== undefined;
  }

  private callToNames(ctx: TickContext, id: EntityId, dwarves: DwarvesReader): boolean {
    if (!this.mayMourn(ctx, id, dwarves)) return false;
    const target = this.activities.hearthside(ctx, id);
    return target >= 0 && this.callAway(ctx, id, (next) => this.activities.startNames(ctx, id, next, target));
  }

  /**
   * Each tick while a reading waits: it is read an hour after the sunset, when its reader is there; without
   * more ado once the reader has been called off, or when `NAMES_WAIT_TICKS` are over.
   */
  tick(ctx: TickContext, dwarves: DwarvesReader, unread: () => readonly string[]): boolean {
    const reading = this.reading;
    if (reading === null) return false;
    const plan = this.activities.plans.get(reading.readerId);
    const coming = plan !== undefined && (plan.names === true || plan.wake !== undefined);
    const waited = ctx.tick - reading.since;
    if (coming && waited < NAMES_WAIT_TICKS && (waited < TICKS_PER_HOUR || plan.phase !== 'use')) return false;
    this.reading = null;
    const heard = unread();
    this.readNames(ctx, dwarves, heard, reading.readerId);
    this.activities.namesRead(ctx.tick);
    return heard.length > 0;
  }

  private readNames(ctx: TickContext, dwarves: DwarvesReader, unread: readonly string[], called: EntityId = 0): void {
    const dead = ctx.readers.of<BuildingsReader>('14').remembered();
    const able = this.readers(ctx, dwarves);
    const reader = able.includes(called) ? called : able[0];
    if (reader === undefined || dead.length === 0) return;
    ctx.emit({ type: 'NamesRead', readerId: reader, count: dead.length, names: dead.slice(-NAMES_READ).reverse().map((entry) => entry.name),
      ...(unread.length === 0 ? {} : { unread: unread.slice() }) });
  }

  /**
   * § Mourning, Sitting with the dead: the errand to the coffin or slab of the dead this dwarf grieves
   * for (15's `friend_died`) and has not sat with, the first buried first. Returns whether it set out.
   */
  visit(ctx: TickContext, id: EntityId, b: Brain, allowed: ((tile: TileIndex) => boolean) | undefined): boolean {
    if (!ctx.readers.has('14') || !ctx.readers.has('15') || !calm(ctx) || this.activities.isBlocked(id, 'comfort', ctx.tick)) return false;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const remembered = buildings.remembered();
    if (remembered.length === 0) return false;
    const mourned = ctx.readers.of<{ mourned(id: EntityId): EntityId[] }>('15').mourned(id);
    if (mourned.length === 0) return false;
    const seen = this.visited.get(id) ?? [];
    const friends = ctx.world.entities.get(id, C.Relationships)?.friends ?? [];
    for (const entry of remembered) {
      if (seen.includes(entry.dwarfId)) continue;
      // An older save's grief names nobody (0): it is for this friend when it is the dwarf's only one.
      if (!mourned.includes(entry.dwarfId) && !(mourned.length === 1 && mourned[0] === 0 && friends.includes(entry.dwarfId))) continue;
      const target = this.graveside(ctx, id, buildings.get(entry.buildingId)?.footprint ?? [], allowed);
      if (target < 0) continue;
      this.activities.startVisit(id, b, entry.dwarfId, target);
      return true;
    }
    return false;
  }

  /** The tile to stand on beside the grave: one no other visitor has first, then a cardinal one, then the lowest index; none outdoors near or after dark. */
  private graveside(ctx: TickContext, id: EntityId, footprint: readonly TileIndex[], allowed: ((tile: TileIndex) => boolean) | undefined): TileIndex {
    const map = ctx.world.map;
    const from = ctx.world.services.movement?.tileOf(id) ?? -1;
    if (from < 0) return -1;
    const [rise, set] = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours() : [0, 24];
    const hour = hourOf(ctx.tick);
    const light = hour >= rise && hour + GRAVE_DAYLIGHT_HOURS < set;
    const own = new Set(footprint);
    // Friends who come together stand on tiles of their own while there are some.
    const taken = new Set(Array.from(this.activities.plans.values(), (plan) => (plan.visit === undefined ? -1 : plan.target)));
    const sides: { tile: TileIndex; taken: number; cardinal: number }[] = [];
    for (const at of footprint) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const tile = map.offset(at, dx, dy, 0);
      if (tile < 0 || own.has(tile) || (!light && map.hasFlag(tile, TileFlag.Outdoor)) || (allowed !== undefined && !allowed(tile))) continue;
      if (!ctx.readers.pathing.passable(tile, 'walker') || !ctx.readers.pathing.reachable(from, tile, 'walker')) continue;
      sides.push({ tile, taken: taken.has(tile) ? 1 : 0, cardinal: dx === 0 || dy === 0 ? 0 : 1 });
    }
    return sides.sort((a, b) => a.taken - b.taken || a.cardinal - b.cardinal || a.tile - b.tile)[0]?.tile ?? -1;
  }

  /** The visit's hour is over: 15 eases the grief (`SatWithTheDead`), and the dwarf does not come again for this death. */
  satWith(ctx: TickContext, id: EntityId, dwarfId: EntityId, tile: TileIndex): void {
    const entry = ctx.readers.of<BuildingsReader>('14').remembered().find((e) => e.dwarfId === dwarfId);
    if (entry === undefined) return;
    this.visited.set(id, [...(this.visited.get(id) ?? []), dwarfId]);
    ctx.emit({ type: 'SatWithTheDead', id, dwarfId, name: entry.name, tile });
  }

  serialize(): { reading?: { readerId: EntityId; since: number }; wake?: EntityId[]; visited?: [EntityId, EntityId[]][] } {
    return {
      ...(this.reading === null ? {} : { reading: { ...this.reading } }),
      ...(this.wake.length > 0 ? { wake: this.wake.slice() } : {}),
      ...(this.visited.size > 0 ? { visited: Array.from(this.visited).sort((a, b) => a[0] - b[0]).map(([id, dead]): [EntityId, EntityId[]] => [id, dead.slice()]) } : {}),
    };
  }

  restore(wake: readonly EntityId[], visited: readonly [EntityId, EntityId[]][], reading?: { readerId: EntityId; since: number }): void {
    this.reading = reading === undefined ? null : { ...reading };
    this.wake = wake.slice();
    this.visited.clear();
    for (const [id, dead] of visited) this.visited.set(id, dead.slice());
  }
}
