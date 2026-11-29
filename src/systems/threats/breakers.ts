/**
 * Siege breakers: `02-systems/18-threats-monsters-and-raids.md` § Siege breakers,
 * `03-content/threat-schedules.md` § Siege breakers. The roles a party comes with (a content row
 * each), the face a breaker works, the hold its work puts on the loiter clock, and the ram (T-822).
 * The pieces every role shares are `breakersFor`, `planBreach`, `holdLoiter` and `loiterHeld`.
 */

import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { RAM_BREAKS } from '@systems/buildings/breaking';
import type { BuildingsReader } from '@systems/buildings/reader';
import { chebyshevDist, hearthGoalTarget, positionOf } from './ai';
import { ARRIVAL_TICKS, BREACH_REPLAN_TICKS, BREACH_SEARCH_LIMIT, BREAKER_HOLD_DAYS } from './constants';
import { earliestTickFromRow } from './schedule';

/** A `siegeBreakers` row (`threat-schedules.md` § Siege breakers). */
export interface SiegeBreakerRow {
  role: string;
  species: string;
  members: number;
  kinds: readonly ('siege' | 'raid')[];
  /** The first season the role can come, by peril 0 to 4; null: never. */
  from: readonly ({ year: number; season: number; day?: number } | null)[];
  renown: number;
}

export const RAM_ROLE = 'ram';
/** The trophy a dropped ram leaves: a log of oak (design § 5, Trophies). */
const RAM_LOG = { item: 'log', material: 'oak' } as const;

/**
 * The breaker roles that join a party of `kind` warned of (or arriving) at `tick`: those whose
 * row's first season for the schedule peril (18 § Schedule peril: the region's peril and the steps
 * renown has taken it, as trollkin and hexers read it) has come and whose renown floor the fortress
 * has reached. `serene_vale` never sees breakers; a role that comes with a raid comes only while
 * the schedule brings no sieges (`sieges`).
 */
export function breakersFor(registry: Registry, kind: string, schedulePeril: number, tick: number, renown: number,
  traits: readonly string[], sieges: boolean): string[] {
  if (traits.includes('serene_vale') || (kind !== 'siege' && kind !== 'raid')) return [];
  if (kind === 'raid' && sieges) return [];
  const column = Math.min(4, Math.max(0, schedulePeril));
  const rows = breakerRows(registry);
  const out: string[] = [];
  for (const row of rows) {
    if (!row.kinds.includes(kind)) continue;
    const from = row.from[column] ?? null;
    if (from === null || tick < earliestTickFromRow(from) || renown < row.renown) continue;
    out.push(row.role);
  }
  return out;
}

/** The row of a role, or undefined. */
export function breakerRow(registry: Registry, role: string): SiegeBreakerRow | undefined {
  return breakerRows(registry).find((r) => r.role === role);
}

/** Every `siegeBreakers` row; none for a registry without the table. */
function breakerRows(registry: Registry): readonly SiegeBreakerRow[] {
  return registry.hasDerived('siegeBreakers') ? registry.derived<readonly SiegeBreakerRow[]>('siegeBreakers') : [];
}

/**
 * A tick of breaker work that made progress holds the party's loiter clock, for at most
 * `BREAKER_HOLD_DAYS` days of each loiter. Work outside loiter holds nothing: there is no clock.
 */
export function holdLoiter(P: Party): void {
  if (P.state !== 'loiter') return;
  if (P.loiterHold?.since !== P.stateSince) P.loiterHold = { since: P.stateSince, ticks: 0 };
  P.loiterHold.ticks = Math.min(BREAKER_HOLD_DAYS * TICKS_PER_DAY, P.loiterHold.ticks + 1);
}

/** The ticks breaker work has added to the current loiter's time. */
export function loiterHeld(P: Party): number {
  return P.loiterHold !== undefined && P.loiterHold.since === P.stateSince ? P.loiterHold.ticks : 0;
}

/** A face a breaker can work: a door locked against the party, or (`walls`) a built wall or fortification. */
function faceAt(t: TileIndex, walls: boolean, buildings: BuildingsReader, ctx: TickContext): { id: EntityId; kind: 'door' | 'wall' } | null {
  const id = buildings.at(t);
  if (id === 0) return null;
  const b = buildings.get(id);
  if (b === undefined || b.state !== 'built') return null;
  if (buildings.doorAt(t)) return ctx.readers.pathing.passable(t, 'walker') ? null : { id, kind: 'door' };
  if (walls && RAM_BREAKS.has(b.typeId) && ctx.world.map.hasFlag(t, TileFlag.Constructed)) return { id, kind: 'wall' };
  return null;
}

/** A face beside (on its level) a passable tile of a walker region other than the party's `want`. */
function shutsAway(face: TileIndex, want: number, ctx: TickContext): boolean {
  const map = ctx.world.map;
  const z = map.zOf(face);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = map.xOf(face) + dx, y = map.yOf(face) + dy;
      if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
      const label = ctx.readers.pathing.labelOf(map.index(x, y, z), 'walker');
      if (label !== 0 && label !== want) return true;
    }
  }
  return false;
}

/**
 * The face between a party and its goal that a breaker of `cls` standing at `crewPos` can work:
 * a search outward from the goal along a walker's steps and through the faces in the way, until a
 * face that shuts the party out of somewhere has beside it, on its level, a tile of the party's
 * region that the breaker can reach. Doors first (the door the party stands at); built walls only where no door
 * serves. Null when none is found within `BREACH_SEARCH_LIMIT` tiles.
 */
export function planBreach(P: Party, crewPos: TileIndex, cls: MovementClass, walls: boolean, ctx: TickContext): Omit<BreachPlan, 'plannedTick' | 'working'> | null {
  if (!ctx.readers.has('14')) return null;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const pathing = ctx.readers.pathing;
  const map = ctx.world.map;
  const leaderPos = positionOf(P.leaderId, ctx);
  const from = leaderPos >= 0 ? leaderPos : crewPos;
  const want = pathing.labelOf(from, 'walker');
  const crewLabel = pathing.labelOf(crewPos, cls);
  if (want === 0 || crewLabel === 0) return null;
  const target = hearthGoalTarget(from, buildings, ctx);
  if (pathing.labelOf(target, 'walker') === want) return null;
  for (const pass of walls ? [false, true] : [false]) {
    const seen = new Set<TileIndex>([target]);
    let frontier: TileIndex[] = [target];
    let visited = 0;
    while (frontier.length > 0 && visited < BREACH_SEARCH_LIMIT) {
      const next: TileIndex[] = [];
      for (let k = 0; k < frontier.length && visited < BREACH_SEARCH_LIMIT; k += 1) {
        const cur = frontier[k] as TileIndex;
        visited += 1;
        const face = cur === target ? null : faceAt(cur, pass, buildings, ctx);
        // A face worth breaking stands between the party and somewhere it cannot go: a gate door
        // whose both sides the party already holds (the second door of a broken gatehouse) is not.
        if (face !== null && shutsAway(cur, want, ctx)) {
          const z = map.zOf(cur);
          const stands: TileIndex[] = [];
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const x = map.xOf(cur) + dx, y = map.yOf(cur) + dy;
              if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
              const t = map.index(x, y, z);
              if (pathing.labelOf(t, 'walker') === want && pathing.passable(t, cls) && pathing.labelOf(t, cls) === crewLabel) stands.push(t);
            }
          }
          // Cardinal sides first: a breaker works a face it stands square to.
          stands.sort((a, b) => (map.xOf(a) === map.xOf(cur) || map.yOf(a) === map.yOf(cur) ? 0 : 1) -
            (map.xOf(b) === map.xOf(cur) || map.yOf(b) === map.yOf(cur) ? 0 : 1) || a - b);
          if (stands.length > 0) return { targetId: face.id, tile: cur, stands, kind: face.kind };
        }
        // The ways a walker could take on: its edges (stairs and ramps among them), and the faces
        // beside it on its level; from a face (or the goal, which may stand on a building), every
        // tile beside it on its level. Not the 26 neighbours `nearestReachable` searches: through a
        // hall's ceiling they reach the surface above it, and the faces of the open ground.
        const neighbours: TileIndex[] = [];
        const open = cur !== target && face === null && pathing.passable(cur, 'walker');
        if (open) for (const [to] of pathing.edges(cur, 'walker')) neighbours.push(to);
        const cz = map.zOf(cur);
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const x = map.xOf(cur) + dx, y = map.yOf(cur) + dy;
            if ((dx === 0 && dy === 0) || !map.inBounds(x, y, cz)) continue;
            const t = map.index(x, y, cz);
            if (!open || faceAt(t, pass, buildings, ctx) !== null) neighbours.push(t);
          }
        }
        neighbours.sort((a, b) => a - b);
        for (const j of neighbours) {
          if (seen.has(j)) continue;
          seen.add(j);
          if (pathing.passable(j, 'walker')) {
            // The party's own side is where the search ends, not a way through.
            if (pathing.labelOf(j, 'walker') !== want) next.push(j);
          } else if (faceAt(j, pass, buildings, ctx) !== null) {
            next.push(j);
          }
        }
      }
      frontier = next;
    }
  }
  return null;
}

function standing(entities: TickContext['world']['entities'], id: EntityId): boolean {
  if (!entities.alive(id) || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) return false;
  if (entities.get(id, C.Body)?.conscious === false) return false;
  const H = entities.get(id, C.Hostile);
  return H !== undefined && H.nerveLost !== true && H.behaviorState !== 'flee';
}

/**
 * The ram crew lost a member (dead, down, caged or running): the ram is dropped where `m` stands,
 * a log of it is left behind, and the crew are trollkin like any other from now on.
 */
function dropRam(m: EntityId, P: Party, crew: readonly EntityId[], pos: TileIndex, ctx: TickContext): void {
  const entities = ctx.world.entities;
  for (const id of crew) {
    const H = entities.get(id, C.Hostile);
    if (H !== undefined) { H.role = 'warriors'; H.breakingDoorId = 0; }
  }
  const plan = P.breach?.[RAM_ROLE];
  (P.breach ??= {})[RAM_ROLE] = { targetId: 0, tile: -1, stands: [], kind: plan?.kind ?? 'door', plannedTick: ctx.tick, working: false, dropped: true };
  const items = ctx.registry.table<{ id: string }>('items').index(RAM_LOG.item);
  const material = ctx.registry.table<{ id: string }>('materials').index(RAM_LOG.material);
  if (items >= 0 && material >= 0) ctx.world.services.spawn.item(items, material, pos, 1, 0);
  ctx.emit({ type: 'RamDropped', partyId: entities.get(m, C.Hostile)?.partyId ?? 0, id: m, tile: pos });
}

/**
 * 18 § Siege breakers, the ram: a member of the ram crew, while its party's goal is shut away,
 * walks on purpose to the face between them and works it with its partner. The crew works as one:
 * its lead strikes (`DoorBreakAttempt` with `ram`) on every tick both stand beside the face. True
 * when this was the member's think; false leaves it to follow its party.
 */
export function ramThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== RAM_ROLE) return false;
  // The crew is counted once the whole party has come (its members arrive over ARRIVAL_TICKS).
  if (ctx.tick - P.arrivedTick < ARRIVAL_TICKS) return false;
  const entities = ctx.world.entities;
  const crew = P.members.filter((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === RAM_ROLE);
  const members = breakerRow(ctx.registry, RAM_ROLE)?.members ?? 2;
  if (crew.length < members || crew.some((id) => !standing(entities, id))) {
    dropRam(m, P, crew, pos, ctx);
    return false;
  }
  if (P.goalUnreachable !== true || P.state === 'retreat') {
    H.breakingDoorId = 0;
    return false;
  }
  const lead = crew[0] as EntityId;
  const plans = (P.breach ??= {});
  let plan = plans[RAM_ROLE];
  // A plan is made again when its face is gone, or when it no longer shuts the party out of
  // anywhere: a plan made on the tick a gate fell reads the labels from before it fell, and would
  // send the crew round to the gatehouse's other door.
  const leaderAt = positionOf(P.leaderId, ctx);
  const want = ctx.readers.pathing.labelOf(leaderAt >= 0 ? leaderAt : pos, 'walker');
  const gone = plan !== undefined && plan.targetId !== 0 && ((ctx.readers.has('14') &&
    ctx.readers.of<BuildingsReader>('14').get(plan.targetId)?.state !== 'built') || !shutsAway(plan.tile, want, ctx));
  if (m === lead && (plan === undefined || gone || (plan.targetId === 0 && ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS))) {
    const cls = entities.get(m, C.Motion)?.movementClass ?? 'large';
    const found = planBreach(P, pos, cls, true, ctx);
    plan = found === null ? { targetId: 0, tile: -1, stands: [], kind: 'door', plannedTick: ctx.tick, working: false }
      : { ...found, plannedTick: ctx.tick, working: false };
    plans[RAM_ROLE] = plan;
  }
  if (plan === undefined || plan.targetId === 0) {
    H.breakingDoorId = 0;
    return false;
  }
  return workFace(m, H, P, plan, crew, pos, ctx);
}

/** The ram crew at its plan: walk to the stands, and strike once both stand beside the face. */
function workFace(m: EntityId, H: Hostile, P: Party, plan: BreachPlan, crew: readonly EntityId[], pos: TileIndex, ctx: TickContext): boolean {
  const plans = P.breach ?? {};
  const lead = crew[0] as EntityId;
  const map = ctx.world.map;
  const beside = (t: TileIndex): boolean => t >= 0 && map.zOf(t) === map.zOf(plan.tile) && chebyshevDist(t, plan.tile, map) <= 1;
  if (!beside(pos)) {
    const stand = plan.stands[Math.min(crew.indexOf(m), plan.stands.length - 1)] as TileIndex;
    H.breakingDoorId = 0;
    if (m === lead) plan.working = false;
    const outcome = ctx.world.services.movement?.walkTo(m, stand, 'combat', ctx);
    // A stand the crew cannot come to: the face is looked for again later.
    if (outcome === 'unreachable') plans[RAM_ROLE] = { ...plan, targetId: 0, plannedTick: ctx.tick, working: false };
    return true;
  }
  if (m === lead) {
    plan.working = crew.every((id) => beside(positionOf(id, ctx)));
    if (plan.working) {
      H.breakingDoorId = plan.targetId;
      ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: plan.targetId, ram: true });
      holdLoiter(P);
    }
  } else {
    H.breakingDoorId = plan.working ? plan.targetId : 0;
  }
  return true;
}
