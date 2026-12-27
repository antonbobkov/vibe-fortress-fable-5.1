/**
 * The webs the hall walks into: `02-systems/18-threats-monsters-and-raids.md` § Cavern monsters, *Webs in the hall*
 * (T-1816). A web outside the caverns is gathered as a chore, with no zone, and so is one that has held a dwarf
 * anywhere; none beside a living spider or its lair, and none about a built cage, which is a ranch's and the zone's.
 * When several were held in a day the hall is told.
 */

import { C } from '@core/components';
import { PRIORITY_DEFAULT, TICKS_PER_DAY } from '@core/constants';
import { Designation, TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { THREAT_RADIUS } from '@systems/dwarves/constants';
import type { JobsReader } from '@systems/jobs';
import { cavernOver } from '@systems/terrain/api';
import { SPIDER, isCaged, type CavernMonsterInfo } from './caverns';
import { WEB_HELD_LINE, WEB_LINE_REST_DAYS, WEB_PATCH_TILES } from './constants';

/** Who was held today, and when the hall was last told; absent while nobody was and it never was. */
export interface WebsHeld {
  day: number;
  ids: EntityId[];
  told?: Tick;
}

/** Whose a web is, as the line tells it: nobody's any more, a spider's that lives by it, or a ranch's. */
export type WebOf = 'chore' | 'spider' | 'ranch';

function near(ctx: TickContext, a: TileIndex, b: TileIndex, within: number): boolean {
  const { map } = ctx.world;
  if (!map.validIndex(a) || !map.validIndex(b)) return false;
  const p = map.unpack(a);
  const q = map.unpack(b);
  return p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= within;
}

/** Whose the web on this tile is: a spider at large counts where it stands and where its lair is. */
export function webOf(ctx: TickContext, tile: TileIndex, monsters: ReadonlyMap<EntityId, CavernMonsterInfo>): WebOf {
  for (const [id, info] of monsters) {
    if (info.species !== SPIDER || !ctx.world.entities.alive(id) || isCaged(ctx.world, id)) continue;
    const p = ctx.world.entities.get(id, C.Position);
    if (near(ctx, info.lairTile, tile, THREAT_RADIUS) || (p !== undefined && near(ctx, ctx.world.map.index(p.x, p.y, p.z), tile, THREAT_RADIUS))) return 'spider';
  }
  if (ctx.readers.has('14')) {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const spider = ctx.registry.table('creatures').index(SPIDER);
    for (const cage of buildings.byTag('cage')) {
      const occupant = buildings.cageOccupant(cage);
      if (occupant !== 0 && ctx.world.entities.get(occupant, C.Creature)?.species === spider && near(ctx, buildings.get(cage)?.origin ?? -1, tile, 1)) return 'ranch';
    }
  }
  return 'chore';
}

/** Orders the web on each of these tiles gathered where nothing is ordered yet, nobody's it is, and a gatherer can come. */
function order(ctx: TickContext, tiles: readonly TileIndex[], monsters: ReadonlyMap<EntityId, CavernMonsterInfo>): void {
  const { map } = ctx.world;
  const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  for (const tile of tiles) {
    if (!map.hasFlag(tile, TileFlag.Web) || !map.hasFlag(tile, TileFlag.Discovered) || map.designationAt(tile) !== Designation.None) continue;
    if (webOf(ctx, tile, monsters) !== 'chore' || jobs?.reachedBeside('gather', [tile]).length === 0) continue;
    ctx.terrain.setDesignation(tile, Designation.Gather, PRIORITY_DEFAULT);
  }
}

/** Each day: the webs outside the caverns. */
export function gatherWebs(ctx: TickContext, webs: ReadonlyMap<TileIndex, EntityId>, monsters: ReadonlyMap<EntityId, CavernMonsterInfo>): void {
  const { map } = ctx.world;
  order(ctx, [...webs.keys()].filter((t) => map.hasFlag(t, TileFlag.Web) && cavernOver(map, t) === 0).sort((a, b) => a - b), monsters);
}

/** A dwarf of the hall was held on this tile: the web and those that hang together with it are gathered, and the hall is told when he is one of several today. */
export function heldInWeb(ctx: TickContext, id: EntityId, tile: TileIndex, held: WebsHeld | null, monsters: ReadonlyMap<EntityId, CavernMonsterInfo>): WebsHeld {
  const { map } = ctx.world;
  const patch: TileIndex[] = [tile];
  for (let k = 0; k < patch.length && patch.length < WEB_PATCH_TILES; k += 1) {
    for (const n of map.neighbors8(patch[k] as TileIndex)) if (map.hasFlag(n, TileFlag.Web) && !patch.includes(n)) patch.push(n);
  }
  order(ctx, patch.sort((a, b) => a - b), monsters);

  const day = Math.floor(ctx.tick / TICKS_PER_DAY);
  const now: WebsHeld = held?.day === day ? held : { day, ids: [], ...(held?.told === undefined ? {} : { told: held.told }) };
  if (now.ids.includes(id)) return now;
  now.ids.push(id);
  if (now.ids.length < WEB_HELD_LINE || (now.told !== undefined && ctx.tick - now.told < WEB_LINE_REST_DAYS * TICKS_PER_DAY)) return now;
  now.told = ctx.tick;
  ctx.emit({ type: 'WebsHold', tile, count: now.ids.length, of: webOf(ctx, tile, monsters) });
  return now;
}
