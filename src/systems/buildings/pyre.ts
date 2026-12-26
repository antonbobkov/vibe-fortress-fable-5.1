/**
 * `14` § The pyre: a ring of stones outdoors to which 13 carries the bodies of foes and beasts and the
 * wood to burn them (§ Building wants). A dwarf sets a slow match to it by day; at dusk, in dry weather, it
 * takes fire by itself, burns till about dawn, warms and lights whoever stands by, and leaves bone ash. Never a body of ours.
 * `Building.pyre` holds the fire and what 14 remembers of it; an empty pyre has none.
 */

import { C, type Building } from '@core/components';
import { hourOf } from '@core/calendar';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { Job, JobsReader } from '@systems/jobs';
import type { BuildingStore } from './build';
import type { HolderWantView } from './racks';
import { PYRE_ASH_BODIES, PYRE_BODIES_PER_FUEL, PYRE_BURN_TICKS, PYRE_GREAT, PYRE_LIGHT_HOURS, PYRE_LIGHT_RADIUS, PYRE_WAIT_HOURS, PYRE_WARM_RADIUS,
  PYRE_WATCH_DAYS, PYRE_WARMTH_C } from './constants';

export const PYRE_TAG = 'pyre';
export const PYRE_KEY = 'pyre:';
const pyreKey = (id: EntityId): string => `${PYRE_KEY}${id}`;

/** The weathers in which nobody lights a pyre; one that burns, burns on. */
const WET: readonly string[] = ['rain', 'storm'];

/** What a pyre shows: nothing on it, bodies and wood laid, on fire, or the ash of the last fire. */
export type PyreLook = 'empty' | 'laid' | 'burning' | 'burnt';

/** A built pyre as the panel, the map and 10 read it (`buildings.pyre(id)`). */
export interface PyreView {
  readonly id: EntityId;
  readonly look: PyreLook;
  /** The bodies laid on it, or those of the fire that burns or has burnt out. */
  readonly bodies: number;
  readonly room: number;
  readonly fuel: number;
  readonly fuelNeeded: number;
  /** A dwarf has set the slow match: it lights at the next dry dusk. */
  readonly match: boolean;
  /** Rain or a storm keeps it from being lit now. */
  readonly wet: boolean;
  /** Its fire will take a grown tree or a wooden building beside it. */
  readonly catches: boolean;
  /** The dwarves who have come to watch in these `PYRE_WATCH_DAYS`. */
  readonly seen: readonly EntityId[];
  readonly footprint: readonly TileIndex[];
}

/** What the pyre asks of the other systems. */
export interface PyreHost {
  readonly weather: () => { state(): string; daylightHours(): readonly [number, number] } | null;
  readonly items: () => { rotStage(id: EntityId): number } | null;
  /** The units of the types that work orders still need (12), which the pyre leaves. */
  readonly ordersNeed: (types: readonly number[]) => number;
  readonly jobs: () => JobsReader | null;
  readonly burnable: (tile: TileIndex) => boolean;
  readonly passable: (tile: TileIndex) => boolean;
}

interface SpeciesRow {
  readonly id: string;
  readonly factionDefault?: string;
  readonly flags?: { readonly butcherable?: boolean };
}

export class PyreStore {
  private litCache: { revision: number; burning: readonly EntityId[]; matched: readonly EntityId[] } | null = null;

  constructor(private readonly store: BuildingStore, private readonly host: PyreHost) {}

  isPyre(b: Building): boolean {
    return this.store.row(b.type).tags.includes(PYRE_TAG);
  }

  private built(): EntityId[] {
    return this.store.byTag(PYRE_TAG).filter((id) => this.store.get(id)?.state === 'built');
  }

  /** The pyres on fire, and those with a match set to them, ascending; looked for again only when a building record has changed. */
  private lit(): { readonly burning: readonly EntityId[]; readonly matched: readonly EntityId[] } {
    const revision = this.store.host.entities.revision(C.Building);
    if (this.litCache === null || this.litCache.revision !== revision) {
      const built = this.built();
      this.litCache = { revision, burning: built.filter((id) => this.store.get(id)?.pyre?.burning === true), matched: built.filter((id) => this.store.get(id)?.pyre?.match !== undefined) };
    }
    return this.litCache;
  }

  /** The pyres on fire, ascending. */
  burning(): readonly EntityId[] {
    return this.lit().burning;
  }

  /** The bodies a pyre holds. */
  private bodies(b: Building): EntityId[] {
    return this.store.heldOf(b).filter((it) => this.store.host.entities.has(it, C.Corpse));
  }

  private fuel(b: Building): number {
    const { entities } = this.store.host;
    return this.store.heldOf(b).reduce((n, it) => (entities.has(it, C.Corpse) ? n : n + (entities.get(it, C.Item)?.count ?? 1)), 0);
  }

  /** The wood for so many bodies: one to start it and one for every ten. */
  static fuelFor(bodies: number): number {
    return bodies === 0 ? 0 : 1 + Math.ceil(bodies / PYRE_BODIES_PER_FUEL);
  }

  /**
   * Whether a body is one for the pyre: a foe's, or a beast's that is of no use to a butcher. Never a dwarf's,
   * nor one of a people that comes as a guest; a beast with meat or bare bones on it waits for a butcher's shop that stands.
   */
  takes(itemId: EntityId): boolean {
    const corpse = this.store.host.entities.get(itemId, C.Corpse);
    if (corpse === undefined || corpse.dwarfName !== null) return false;
    const row = this.store.host.registry.table<SpeciesRow>('creatures').byIndex(corpse.species);
    if (row === undefined || row.id === 'dwarf' || !/^(hostile|wild)/.test(row.factionDefault ?? 'wild')) return false;
    if (row.flags?.butcherable !== true) return true;
    return (this.host.items()?.rotStage(itemId) ?? 0) === 2 || !this.store.byType('butcher').some((id) => this.store.get(id)?.state === 'built');
  }

  /** The hauls bound for it that can go on: one that is blocked (a body behind a locked door, or in a pit) may be so for ever, and nobody waits for it. */
  private bound(id: EntityId): Job[] {
    return (this.host.jobs()?.list() ?? []).filter((job) => job.data['holder'] === id && job.state !== 'blocked');
  }

  /** What 13 carries to it: bodies up to its row's count, and once one lies there, first, the wood for them and for those on their way; nothing while it burns. */
  wants(id: EntityId): HolderWantView[] {
    const b = this.store.get(id);
    if (b === undefined || b.state !== 'built' || b.pyre?.burning === true) return [];
    const [body, wood] = this.store.row(b.type).wants ?? [];
    if (body === undefined || wood === undefined) return [];
    const dead: HolderWantView = { types: this.store.typesOf(body.match), count: body.count, accepts: (it) => this.takes(it) };
    const laid = this.bodies(b).length;
    if (laid === 0) return [dead];
    const coming = laid >= body.count ? 0 : this.bound(id).filter((job) => this.store.host.entities.has(job.target.ref as EntityId, C.Corpse)).length;
    const types = this.store.typesOf(wood.match);
    const leave = this.host.ordersNeed(types);
    return [{ types, count: PyreStore.fuelFor(Math.min(body.count, laid + coming)), units: true, ...(leave > 0 ? { leave } : {}) }, dead];
  }

  view(id: EntityId): PyreView | undefined {
    const b = this.store.get(id);
    if (b === undefined || b.state !== 'built' || !this.isPyre(b)) return undefined;
    const laid = this.bodies(b).length;
    const burning = b.pyre?.burning === true;
    return {
      id,
      look: burning ? 'burning' : laid > 0 ? 'laid' : (b.pyre?.bodies ?? 0) > 0 ? 'burnt' : 'empty',
      bodies: burning || laid === 0 ? b.pyre?.bodies ?? 0 : laid,
      room: this.store.row(b.type).wants?.[0]?.count ?? 0,
      fuel: this.fuel(b),
      fuelNeeded: PyreStore.fuelFor(laid),
      match: b.pyre?.match !== undefined,
      wet: WET.includes(this.host.weather()?.state() ?? ''),
      catches: this.beside(b).some((t) => this.wouldCatch(t)),
      seen: b.pyre?.seen ?? [],
      footprint: b.footprint,
    };
  }

  /** The tiles round a pyre, on its level, in index order. */
  private beside(b: Building): TileIndex[] {
    const { map } = this.store.host;
    const own = new Set(b.footprint);
    const out = new Set<TileIndex>();
    for (const t of b.footprint) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const n = map.offset(t, dx, dy, 0);
      if (n >= 0 && !own.has(n)) out.add(n);
    }
    return Array.from(out).sort((a, z) => a - z);
  }

  /** A grown tree or a wooden wall beside the fire catches; the grass and brush of the ring are trodden down. */
  private wouldCatch(t: TileIndex): boolean {
    const { map } = this.store.host;
    return (map.kindAt(t) === TileKind.Tree || map.hasFlag(t, TileFlag.Constructed)) && this.host.burnable(t);
  }

  /** `buildings.pyreCatches(tiles)`: whether a pyre on these tiles would set fire to a tree or a wooden wall beside it (the build tool's warning). */
  catches(footprint: readonly TileIndex[]): boolean {
    const own = new Set(footprint);
    return this.beside({ footprint: footprint.slice() } as Building).some((t) => !own.has(t) && this.wouldCatch(t));
  }

  /** Where things taken off it, and its ash, are laid: the first tile beside it that a dwarf can walk on. */
  landing(b: Building): TileIndex {
    return this.beside(b).find((t) => this.host.passable(t)) ?? this.store.anchorOf(b);
  }

  /** The degrees a pyre that burns adds to a tile, 0 with none near. */
  warmthAt(i: TileIndex): number {
    return this.nearFire(i, PYRE_WARM_RADIUS) ? PYRE_WARMTH_C : 0;
  }

  /** Comfort light: a thief who goes past a pyre is seen. */
  lightsAt(i: TileIndex): boolean {
    return this.nearFire(i, PYRE_LIGHT_RADIUS);
  }

  private nearFire(i: TileIndex, radius: number): boolean {
    const ids = this.burning();
    if (ids.length === 0) return false;
    const { map } = this.store.host;
    return ids.some((id) => (this.store.get(id) as Building).footprint.some((t) => map.zOf(t) === map.zOf(i) &&
      Math.max(Math.abs(map.xOf(t) - map.xOf(i)), Math.abs(map.yOf(t) - map.yOf(i))) <= radius));
  }

  /** The day a great pyre last burned (the tick it was lit), or -1: 18 asks what goblins on their way have seen. */
  lastGreat(): number {
    return this.store.byTag(PYRE_TAG).reduce((last, id) => Math.max(last, this.store.get(id)?.pyre?.great ?? -1), -1);
  }

  /** § The pyre: one `light_pyre` job for each that has its bodies and its wood and nothing more on its way, in dry weather, at any hour: it sets the match. */
  produce(ctx: TickContext): void {
    for (const id of this.store.byTag(PYRE_TAG)) {
      const wanted = this.store.get(id)?.pyre?.match === undefined && this.ready(id, true);
      if (wanted === ctx.jobs.exists(pyreKey(id))) continue;
      if (wanted) {
        const b = this.store.get(id) as Building;
        ctx.jobs.create(pyreKey(id), { type: 'light_pyre', target: { kind: 'building', ref: id }, workTile: 'adjacent', inputs: [], data: { anchorTile: b.origin } });
        continue;
      }
      // A dwarf who has set out is not called back for one more body, only when there is nothing to light or it rains.
      const job = this.host.jobs()?.byKey(pyreKey(id));
      if (job !== undefined && !this.ready(id, false)) ctx.jobs.cancel(job.id, 'target_invalid');
    }
  }

  /** It has a body and the wood for what it holds, in dry weather; when it waits, also nothing more on its way, or no room for it. */
  private ready(id: EntityId, waits: boolean): boolean {
    const v = this.view(id);
    if (v === undefined || v.look !== 'laid' || v.wet || v.fuel < v.fuelNeeded || this.store.get(id)?.settings['deconstruct'] === true) return false;
    return !waits || v.bodies >= v.room || this.bound(id).length === 0;
  }

  /** The match is set. */
  complete(job: Job): void {
    const id = job.target.ref as EntityId;
    const b = this.store.get(id);
    if (b !== undefined && this.ready(id, false)) this.store.write(id, { pyre: { until: 0, bodies: 0, ...b.pyre, match: job.workerId } });
  }

  /** It takes fire: the bodies and the wood are the fire's now, and what stands too near catches. */
  private ignite(id: EntityId, ctx: TickContext): void {
    const b = this.store.get(id) as Building;
    const { map, entities } = this.store.host;
    const dead = this.bodies(b);
    const species = this.store.host.registry.table<SpeciesRow>('creatures');
    const foes = dead.filter((it) => (species.byIndex(entities.get(it, C.Corpse)?.species ?? -1)?.factionDefault ?? '').startsWith('hostile')).length;
    const great = dead.length >= PYRE_GREAT;
    const seenSince = b.pyre?.seenSince;
    const fresh = seenSince === undefined || ctx.tick - seenSince >= PYRE_WATCH_DAYS * TICKS_PER_DAY;
    this.store.write(id, { held: [], pyre: { burning: true, until: ctx.tick + PYRE_BURN_TICKS, bodies: dead.length,
      ...(great ? { great: ctx.tick } : b.pyre?.great === undefined ? {} : { great: b.pyre.great }),
      // Who has watched one lately has seen it: nobody comes every evening.
      seenSince: fresh ? ctx.tick : seenSince, seen: fresh ? [] : b.pyre?.seen ?? [] } });
    for (const it of this.store.heldOf(b)) ctx.world.services.items?.destroy(it, 'burned');
    ctx.emit({ type: 'PyreLit', id, tile: this.store.anchorOf(b), bodies: dead.length, foes, great, byId: b.pyre?.match ?? 0 });
    ctx.emit({ type: 'BuildingStateChanged', id, state: 'burning' });
    for (const t of this.beside(b)) if (this.wouldCatch(t) && map.fluidLevelAt(t) === 0) ctx.emit({ type: 'TileIgnited', tile: t, dwarfId: 0 });
  }

  /** From dusk, for `PYRE_LIGHT_HOURS`, each with a match set takes fire; each fire whose hours are over goes out, and leaves its ash beside it. */
  tick(ctx: TickContext): void {
    const { burning: ids, matched } = this.lit();
    if (matched.length > 0) {
      const dusk = Math.floor(this.host.weather()?.daylightHours()[1] ?? 18);
      const hour = hourOf(ctx.tick);
      if (hour >= dusk && hour < dusk + PYRE_LIGHT_HOURS) for (const id of matched) if (this.ready(id, hour < dusk + PYRE_WAIT_HOURS)) this.ignite(id, ctx);
    }
    if (ids.length === 0) return;
    const items = ctx.registry.table('items');
    const materials = ctx.registry.table('materials');
    for (const id of ids.slice()) {
      const b = this.store.get(id) as Building;
      const fire = b.pyre as NonNullable<Building['pyre']>;
      if (ctx.tick < fire.until) continue;
      const { burning: _out, ...rest } = fire;
      this.store.write(id, { pyre: rest });
      const ash = Math.ceil(fire.bodies / PYRE_ASH_BODIES);
      const tile = this.landing(b);
      ctx.world.services.spawn.item(items.index('bone_ash'), materials.index('bone'), tile, ash);
      ctx.emit({ type: 'PyreBurnt', id, tile, bodies: fire.bodies, ash });
      ctx.emit({ type: 'BuildingStateChanged', id, state: 'burnt' });
    }
  }

  /** `PyreWatched`: the dwarf has had its look, and does not come again for `PYRE_WATCH_DAYS`. */
  handle(event: GameEvent): void {
    if (event.type !== 'PyreWatched') return;
    const id = event['buildingId'] as EntityId;
    const pyre = this.store.get(id)?.pyre;
    if (pyre !== undefined) this.store.write(id, { pyre: { ...pyre, seen: [...(pyre.seen ?? []), event['id'] as EntityId] } });
  }
}
