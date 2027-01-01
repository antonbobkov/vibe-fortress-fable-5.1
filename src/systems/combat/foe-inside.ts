/**
 * 16 § Squads, a foe inside the doors: whether a foe who has shown himself is in the halls, since when, and who. 10 ends
 * the breaks, the meals and the walk to bed of the soldiers on duty by it, and wakes who sleeps near him.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { cavernOver } from '@systems/terrain/api';
import { INSIDE_LOOK_TICKS, INSIDE_STAY_TICKS, INSIDE_TILES, NOISE_TILES, RAID_QUIET_TICKS, RAID_UP_TICKS } from './constants';
import { isGuest } from './factions';
import { classWalksTo } from './threats';

/**
 * Saved while there is one, and for `RAID_QUIET_TICKS` after. `since`: when the first came in; `last`: the last look that found one; `foes`: who are
 * in, by id, or were within `INSIDE_STAY_TICKS`; `out`: of them who stepped out while another stayed in, and when he was last in. Who is not in it was in at `last`.
 */
export interface FoesInside { readonly since: Tick; readonly last: Tick; readonly foes: readonly EntityId[]; readonly out?: readonly (readonly [EntityId, Tick])[] }

/** `none`: nobody he could come at; `up`: he is wanted; `near`: the same, and it is loud where he is; `turns`: it has gone on too long. */
export type InsideCall = 'none' | 'up' | 'near' | 'turns';

/** Whether a creature is a foe who is up and in the open: hostile to the hall, awake, and neither hidden, caged, let be nor bodiless. */
export function foeAfoot(entities: EntityStore, id: EntityId): boolean {
  const creature = entities.get(id, C.Creature);
  if (creature === undefined || !entities.alive(id) || creature.bodiless === true || (creature.cagedIn ?? 0) !== 0 || isGuest(entities, id)) return false;
  const hostile = entities.get(id, C.Hostile);
  const wild = entities.get(id, C.Wild);
  if (hostile?.stealthed === true || hostile?.quiet === true || wild?.state === 'sleep' || entities.get(id, C.Body)?.conscious === false) return false;
  return creature.faction.startsWith('hostile') || creature.faction === 'deep' || (creature.faction === 'wild' && wild?.state === 'attack');
}

/**
 * Whether he is inside the doors: under a roof, in no cavern, with something the hall has built or a zone within `INSIDE_TILES` of
 * him on his level. So the halls count and the streets between them, and an old tomb, a far tunnel and a cave do not.
 */
export function isInside(ctx: Pick<TickContext, 'world' | 'readers'>, id: EntityId): boolean {
  const p = ctx.world.entities.get(id, C.Position);
  if (p === undefined) return false;
  const tile = ctx.world.map.index(p.x, p.y, p.z);
  if (ctx.readers.map.isOutdoor(tile) || cavernOver(ctx.world.map, tile) !== 0 || !ctx.readers.has('14')) return false;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const { map } = ctx.world;
  for (let y = Math.max(0, p.y - INSIDE_TILES); y <= Math.min(map.h - 1, p.y + INSIDE_TILES); y += 1) {
    for (let x = Math.max(0, p.x - INSIDE_TILES); x <= Math.min(map.w - 1, p.x + INSIDE_TILES); x += 1) {
      const near = map.index(x, y, p.z);
      if (buildings.at(near) !== 0 || buildings.zoneAt(near) !== 0) return true;
    }
  }
  return false;
}

/** One tick of the watch: a look every `INSIDE_LOOK_TICKS`. Null with nobody in for `RAID_QUIET_TICKS`, and in a hall with no squad. */
export function stepFoesInside(ctx: TickContext, was: FoesInside | null): FoesInside | null {
  if (ctx.tick % INSIDE_LOOK_TICKS !== 0) return was;
  const entities = ctx.world.entities as EntityStore;
  if (entities.with(C.Squad).length === 0) return null;
  const ids = new Set([...entities.with(C.Hostile), ...entities.with(C.Wild)]);
  const now = [...ids].filter((id) => foeAfoot(entities, id) && isInside(ctx, id)).sort((a, b) => a - b);
  // Who has stepped out at the door counts as in for a while: he is back at the next look as often as not.
  const seen = (id: EntityId): Tick => was?.out?.find(([who]) => who === id)?.[1] ?? was?.last ?? 0;
  const left = (was?.foes ?? []).filter((id) => !now.includes(id) && ctx.tick - seen(id) < INSIDE_STAY_TICKS && foeAfoot(entities, id));
  if (now.length === 0 && (was === null || ctx.tick - was.last >= RAID_QUIET_TICKS)) return null;
  if (now.length === 0 && left.length === was?.foes.length) return was;
  const last = now.length > 0 ? ctx.tick : was?.last ?? ctx.tick;
  const out = left.filter((id) => seen(id) !== last).map((id) => [id, seen(id)] as const);
  return { since: was?.since ?? ctx.tick, last, foes: [...now, ...left].sort((a, b) => a - b), ...(out.length > 0 ? { out } : {}) };
}

/** What the foes inside ask of one soldier on duty: nothing when he can walk to none of them. */
export function insideCall(ctx: Pick<TickContext, 'readers'>, inside: FoesInside | null, id: EntityId, now: Tick): InsideCall {
  if (inside === null || inside.foes.length === 0) return 'none';
  const { entities, map } = ctx.readers;
  const p = entities.get(id, C.Position);
  if (p === undefined) return 'none';
  const at = map.index(p.x, p.y, p.z);
  let call: InsideCall = 'none';
  for (const foe of inside.foes) {
    const q = entities.get(foe, C.Position);
    if (q === undefined || !entities.alive(foe) || !classWalksTo(ctx.readers, entities.get(id, C.Motion)?.movementClass ?? 'walker', at, map.index(q.x, q.y, q.z))) continue;
    if (now - inside.since >= RAID_UP_TICKS) return 'turns';
    if (Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + 2 * Math.abs(p.z - q.z) <= NOISE_TILES) return 'near';
    call = 'up';
  }
  return call;
}
