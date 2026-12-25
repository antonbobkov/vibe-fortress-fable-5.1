/**
 * The order to put a barrow's good back (`13-items-and-storage.md` § Putting a grave good back;
 * `03-terrain-and-mining.md` § Barrows). The order stands on the item (`Item.returning`), which stays
 * forbidden to everyone else. While the grave has a keeper, its haul is made only by daylight with
 * time enough left to lay the good down and be gone, so the bearer walks under the keeper's truce (18).
 */

import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { tilesApart } from '@core/keeper';
import type { JobsApi, ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { HAUL_PRIORITY } from '@systems/jobs/constants';
import type { TerrainReader } from '@systems/terrain';
import { liesInChamber } from '@systems/terrain/barrows';
import { KEEPER_TRUCE_RING, WIGHT_REACH_NIGHT } from '@systems/threats/constants';
import type { WeatherReader } from '@systems/weather/reader';
import type { ItemCore } from './api';
import { RETURN_TICKS_PER_TILE } from './constants';
import type { JobsView } from './hauling';

/** How far an order to put a good back has come: shut in a forbidden container, held for daylight, no way into the chamber, waiting for a dwarf, or on its way. */
export type ReturnOrder = 'shut_in' | 'waiting' | 'no_way' | 'ready' | 'begun';

type Barrow = ReturnType<TerrainReader['barrows']>[number];

/** What keeps a good out of a hauler's hands: the merchants', the depot's, a dwarf's own, or furniture. */
const NOT_FREE = ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Owned | ItemFlag.Installed;
/** Beyond this from a grave's middle its keeper reaches nobody, by day or by night. */
const CLEAR_OF_KEEPER = WIGHT_REACH_NIGHT + KEEPER_TRUCE_RING;

export function returnKey(itemId: EntityId): string {
  return `return:${itemId}`;
}

export class GraveReturns {
  constructor(private readonly core: ItemCore, private readonly readers: ReaderSetLike, private readonly jobsView: () => JobsView | null) {}

  private barrows(): readonly Barrow[] {
    return this.readers.has('03') ? this.readers.of<TerrainReader>('03').barrows() : [];
  }

  private inChamber(b: Barrow, id: EntityId): boolean {
    return liesInChamber(this.core.host.map, b.centre, id, { entities: this.core.host.entities, tileOf: (i) => this.core.tileOf(i) });
  }

  /** `items.inGrave(id)`: a good that lies in the chamber of the open barrow it is from. */
  inGrave(id: EntityId): boolean {
    const b = this.barrows()[this.core.get(id)?.graveOf ?? -1];
    return b?.opened === true && this.inChamber(b, id);
  }

  /** `items.returnable(id)`: a good of an open barrow that lies free outside its chamber. */
  returnable(id: EntityId): boolean {
    const it = this.core.get(id);
    if (it?.graveOf === undefined || it.carriedBy !== 0 || (it.flags & NOT_FREE) !== 0 || this.core.tileOf(id) < 0) return false;
    const b = this.barrows()[it.graveOf];
    return b?.opened === true && !this.inChamber(b, id);
  }

  /** `items.returnOrdered(id)`: how far the order to put it back has come, or null with none. */
  ordered(id: EntityId): ReturnOrder | null {
    const it = this.core.get(id);
    const b = it?.returning === true ? this.barrows()[it.graveOf ?? -1] : undefined;
    if (b === undefined) return null;
    const state = this.jobsView()?.byKey(returnKey(id))?.state;
    if (state !== undefined && state !== 'open' && state !== 'blocked') return 'begun';
    if (this.shutIn(id)) return 'shut_in';
    if (state !== undefined) return 'ready';
    if (this.layTile(b, id) < 0) return 'no_way';
    return this.timeEnough(b, id, false) ? 'ready' : 'waiting';
  }

  /** Whether the good lies in a forbidden container, which nobody takes anything from (13's search), an ordered good either. */
  private shutIn(id: EntityId): boolean {
    const holder = this.core.get(id)?.containerId ?? 0;
    return holder !== 0 && this.core.hasFlag(holder, ItemFlag.Forbidden);
  }

  /** `ReturnGraveGood { itemId, cancel? }`: order a good put back, or withdraw an order no dwarf has begun. */
  order(cmd: Command, ctx: TickContext): CommandResult {
    const id = cmd['itemId'];
    if (typeof id !== 'number' || !this.core.isItem(id)) return reject('not_found');
    if (cmd['cancel'] === true) {
      const state = this.ordered(id);
      if (state === null) return reject('precondition_failed');
      if (state === 'begun') return reject('has_progress');
      this.end(id, ctx.jobs);
      return OK;
    }
    if (!this.returnable(id)) return reject('precondition_failed');
    const reserved = this.core.item(id).reservedBy;
    if (reserved !== 0) ctx.jobs.cancel(reserved, 'forbidden');
    this.core.setFlag(id, ItemFlag.Forbidden, true);
    this.core.setReturning(id, true);
    this.tend(id, ctx);
    return OK;
  }

  /** Each items tick: every order's haul is made, held or called back. */
  tick(ctx: TickContext): void {
    for (const b of this.barrows()) for (const id of b.laid ?? []) if (this.core.get(id)?.returning === true) this.tend(id, ctx);
  }

  /** The good is laid down, wherever it was brought: the order is done. */
  laid(id: EntityId): void {
    this.core.release(id);
    this.core.setReturning(id, false);
  }

  private end(id: EntityId, jobs: JobsApi): void {
    const job = this.jobsView()?.byKey(returnKey(id));
    if (job !== undefined) jobs.cancel(job.id, 'target_invalid');
    this.core.setReturning(id, false);
  }

  private tend(id: EntityId, ctx: TickContext): void {
    const { core } = this;
    const it = core.item(id);
    const b = this.barrows()[it.graveOf ?? -1];
    const view = this.jobsView();
    if (b === undefined || view === null) return;
    const kept = view.byKey(returnKey(id));
    const job = kept === undefined ? undefined : view.get(kept.id);
    if (job?.state === 'working' || job?.state === 'completing') return;
    // Sold, or back in its chamber by another way.
    if ((it.flags & ItemFlag.Merchant) !== 0 || this.inChamber(b, id)) { this.end(id, ctx.jobs); return; }
    // A bearer who died dropped it as fortress stock: it is held for this haul alone again.
    core.setFlag(id, ItemFlag.Forbidden, true);
    if (job !== undefined) {
      const waits = job.state === 'open' || job.state === 'blocked';
      if ((waits && this.shutIn(id)) || !this.timeEnough(b, id, true) || typeof job.workTile !== 'number' || !this.passable(job.workTile)) ctx.jobs.cancel(job.id, 'target_invalid');
      return;
    }
    if (it.carriedBy !== 0 || (it.flags & NOT_FREE) !== 0 || this.shutIn(id) || !this.timeEnough(b, id, false)) return;
    const tile = this.layTile(b, id);
    if (tile < 0) return;
    ctx.jobs.create(returnKey(id), { type: 'return_grave_good', priority: HAUL_PRIORITY, target: { kind: 'entity', ref: id },
      workTile: tile, inputs: [{ filter: { itemId: id }, count: 1, wholeItem: true }], data: {} });
  }

  private passable(i: TileIndex): boolean {
    return !this.readers.has('pathing') || this.readers.pathing.passable(i, 'walker', { faction: 'fortress' });
  }

  /** Where it is laid: the chamber's tile with the fewest items that a dwarf can walk to from the good, off the keeper's own when another will do; or -1. */
  private layTile(b: Barrow, id: EntityId): TileIndex {
    const { map } = this.core.host;
    const pathing = this.readers.has('pathing') ? this.readers.pathing : null;
    const from = pathing?.labelOf(this.core.tileOf(id), 'walker') ?? 0;
    const open = [b.centre, ...map.neighbors8(b.centre)].filter((t) => t >= 0 && this.passable(t) && (from === 0 || pathing?.labelOf(t, 'walker') === from));
    const load = (t: TileIndex): number => (t === b.centre ? 1000 : 0) + this.readers.entities.at(t).filter((e) => this.core.isItem(e)).length;
    return open.sort((x, y) => load(x) - load(y) || x - y)[0] ?? -1;
  }

  /**
   * Whether the haul may be made now, or go on (`begun`). A grave with no keeper: always. Else by
   * daylight only, with `RETURN_TICKS_PER_TILE` left for each tile from the good to the grave and out
   * past its keeper's reach by night. A good too far for that is carried toward the grave while half
   * the day is left, and by a bearer still clear of the keeper until sunset.
   */
  private timeEnough(b: Barrow, id: EntityId, begun: boolean): boolean {
    const keeper = b.keeperId ?? 0;
    if (keeper === 0 || !this.readers.entities.alive(keeper) || (this.readers.entities.get(keeper, C.Creature)?.cagedIn ?? 0) !== 0) return true;
    const [rise, set] = this.readers.has('06') ? this.readers.of<WeatherReader>('06').daylightHours() : [6, 18];
    const now = this.readers.calendar.tick % TICKS_PER_DAY;
    const left = set * TICKS_PER_HOUR - now;
    if (now < rise * TICKS_PER_HOUR || left <= 0) return false;
    const apart = tilesApart(this.core.host.map, this.core.tileOf(id), b.centre);
    if (left >= (apart + CLEAR_OF_KEEPER) * RETURN_TICKS_PER_TILE) return true;
    return apart > CLEAR_OF_KEEPER && (begun || left * 2 >= (set - rise) * TICKS_PER_HOUR);
  }
}
