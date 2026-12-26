/**
 * `14` § Carry the hearth, the walk: when the new hearth stands cold, one dwarf lifts the embers out of the old one
 * and carries them through the hall, whoever is free walks behind, and the fire is laid in the new hearth.
 */
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { Activities } from './activities';
import { EMBERS_FEW, EMBERS_FROM_HOUR, EMBERS_GAP, EMBERS_GATHER_TICKS, EMBERS_LAY_TICKS, EMBERS_TO_HOUR, EMBERS_WALKERS } from './constants';
import { quiet, type Mourning } from './mourning';
import type { DwarvesReader } from './reader';

/** The walk under way (saved): who carries the embers, who walks behind in their order, and since when the phase stands. */
export interface EmbersState {
  phase: 'gather' | 'walk' | 'lay';
  carrierId: EntityId;
  walkers: EntityId[];
  since: number;
  /** How many have set off behind the carrier. */
  sent: number;
}

/** `dwarves.embers()`: who carries the fire now, for the map and Look. */
export interface EmbersView {
  readonly carrierId: EntityId;
  readonly walkers: readonly EntityId[];
}

export class Embers {
  /** Null when no fire is on its way. */
  state: EmbersState | null = null;

  constructor(private readonly activities: Activities, private readonly mourning: Mourning) {
    activities.embersWait = () => this.state !== null;
  }

  /** Whether the dwarf walks with the fire now, at the walk's pace. */
  walks(id: EntityId): boolean {
    return this.state !== null && this.state.phase !== 'gather' && (this.state.carrierId === id || this.state.walkers.includes(id));
  }

  view(): EmbersView | null {
    return this.state === null || this.state.phase === 'gather' ? null : { carrierId: this.state.carrierId, walkers: this.state.walkers };
  }

  /** `HourPassed`: in the middle of a calm day the hall is called to the old hearth. */
  hour(ctx: TickContext, hour: number, dwarves: DwarvesReader): void {
    if (this.state !== null || hour < EMBERS_FROM_HOUR || hour >= EMBERS_TO_HOUR || !ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const next = buildings.coldHearth();
    if (next === 0 || buildings.get(buildings.hearth())?.state !== 'built' || !quiet(ctx)) return;
    const call = (id: EntityId, activity: string): boolean => {
      const target = this.activities.hearthside(ctx, id);
      if (target < 0 || !this.reaches(ctx, id, next)) return false;
      return this.mourning.call(ctx, id, dwarves, (brain) => this.activities.startEmbers(ctx, id, brain, target, activity));
    };
    // The Thane carries the fire, or else the oldest who can come.
    const carrierId = this.mourning.readers(ctx, dwarves).find((id) => call(id, 'embers'));
    if (carrierId === undefined) return;
    // Whoever has no work in hand, children too; from a busy hall a few leave theirs.
    const busy = (id: EntityId): boolean => (ctx.world.entities.get(id, C.Worker)?.jobId ?? 0) !== 0;
    const others = dwarves.list().filter((id) => id !== carrierId);
    const walkers: EntityId[] = [];
    for (const [ids, most] of [[others.filter((id) => !busy(id)), EMBERS_WALKERS], [others.filter(busy), EMBERS_FEW]] as const) {
      for (const id of ids) if (walkers.length < most && call(id, 'embers_walk')) walkers.push(id);
    }
    this.state = { phase: 'gather', carrierId, walkers, since: ctx.tick, sent: 0 };
  }

  private reaches(ctx: TickContext, id: EntityId, hearth: EntityId): boolean {
    return this.activities.hearthside(ctx, id, hearth) >= 0;
  }

  /** Whether the dwarf is still with the fire: not called off by a foe, a want or a wound. */
  private comes(id: EntityId): boolean {
    return this.activities.plans.get(id)?.embers === true;
  }

  private stands(id: EntityId): boolean {
    const plan = this.activities.plans.get(id);
    return plan?.embers === true && plan.phase === 'use';
  }

  /** Each tick of the walk. A carrier called off, or a hearth gone, ends it: the embers go back, and another evening is tried. */
  tick(ctx: TickContext): void {
    const walk = this.state;
    if (walk === null) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const next = buildings.coldHearth();
    const old = buildings.hearth();
    if (next === 0 || !this.comes(walk.carrierId) || !quiet(ctx)) { this.end(ctx); return; }
    const gone = walk.walkers.filter((id) => !this.comes(id));
    if (gone.length > 0) {
      walk.sent -= walk.walkers.slice(0, walk.sent).filter((id) => gone.includes(id)).length;
      walk.walkers = walk.walkers.filter((id) => !gone.includes(id));
    }
    const waited = ctx.tick - walk.since;
    if (walk.phase === 'gather') {
      if (!this.stands(walk.carrierId) || (waited < EMBERS_GATHER_TICKS && walk.walkers.some((id) => !this.stands(id)))) return;
      if (!this.send(ctx, walk.carrierId, next)) { this.end(ctx); return; }
      // Those nearest the carrier fall in first.
      const at = (id: EntityId): number => this.away(ctx, id, walk.carrierId);
      walk.walkers.sort((a, b) => at(a) - at(b) || a - b);
      walk.phase = 'walk'; walk.since = ctx.tick; walk.sent = 0;
      const tile = buildings.get(old)?.origin ?? -1;
      ctx.emit({ type: 'EmbersLifted', dwarfId: walk.carrierId, tile, came: walk.walkers.length, walk: walk.walkers.length === 0 ? 'alone' : 'along' });
      return;
    }
    if (walk.phase === 'walk') {
      while (walk.sent < walk.walkers.length && waited >= (walk.sent + 1) * EMBERS_GAP) {
        this.send(ctx, walk.walkers[walk.sent] as EntityId, next);
        walk.sent += 1;
      }
      if (!this.stands(walk.carrierId)) return;
      walk.phase = 'lay'; walk.since = ctx.tick;
      return;
    }
    for (; walk.sent < walk.walkers.length; walk.sent += 1) this.send(ctx, walk.walkers[walk.sent] as EntityId, next);
    // The fire is laid when the hall stands round it, or has had its time to come.
    if (waited < EMBERS_LAY_TICKS && walk.walkers.some((id) => !this.stands(id))) return;
    const map = ctx.world.map;
    const tile = buildings.get(next)?.origin ?? -1;
    const from = buildings.get(old)?.origin ?? tile;
    const fall = map.zOf(from) - map.zOf(tile);
    ctx.emit({ type: 'HearthMoved', id: next, fromId: old, dwarfId: walk.carrierId, tile, came: walk.walkers.length, way: fall > 0 ? 'down' : fall < 0 ? 'up' : 'over' });
    this.end(ctx);
  }

  private away(ctx: TickContext, a: EntityId, b: EntityId): number {
    const p = ctx.world.entities.get(a, C.Position);
    const q = ctx.world.entities.get(b, C.Position);
    return p === undefined || q === undefined ? Infinity : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
  }

  /** Sets one who stood by the old hearth on the way to the new one. */
  private send(ctx: TickContext, id: EntityId, hearth: EntityId): boolean {
    const target: TileIndex = this.activities.hearthside(ctx, id, hearth);
    return target >= 0 && this.activities.goWithEmbers(ctx, id, target);
  }

  /** Those still there stand an hour more by whichever fire they are at. */
  private end(ctx: TickContext): void {
    this.state = null;
    this.activities.embersOver(ctx.tick);
  }

  serialize(): { embers?: EmbersState } {
    return this.state === null ? {} : { embers: { ...this.state, walkers: this.state.walkers.slice() } };
  }

  restore(state: EmbersState | undefined): void {
    this.state = state === undefined ? null : { ...state, walkers: state.walkers.slice() };
  }
}
