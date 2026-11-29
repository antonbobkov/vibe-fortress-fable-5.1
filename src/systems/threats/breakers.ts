/**
 * Siege breakers: `02-systems/18-threats-monsters-and-raids.md` § Siege breakers,
 * `03-content/threat-schedules.md` § Siege breakers. The roles a party comes with (a content row
 * each), the face a breaker works, the hold its work puts on the loiter clock, the ram (T-822) and
 * the picklock (T-823). The pieces every role shares are `breakersFor`, `planBreach`, `holdLoiter`
 * and `loiterHeld`.
 */

import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { pickTicksOf, RAM_BREAKS } from '@systems/buildings/breaking';
import { CANDLE_SPOT_BONUS } from '@systems/buildings/constants';
import type { BuildingsReader, BuildingView } from '@systems/buildings/reader';
import { chebyshevDist, fortressTargets, hearthGoalTarget, loseNerve, positionOf, type FortressTarget } from './ai';
import {
  ARRIVAL_TICKS,
  BREACH_REPLAN_TICKS,
  BREACH_SEARCH_LIMIT,
  BREAKER_HOLD_DAYS,
  PICK_HEAR_RADIUS,
  PICK_REPLAN_TICKS,
  WRONG_DOOR_ODDS,
} from './constants';
import { earliestTickFromRow } from './schedule';

/** A `siegeBreakers` row (`threat-schedules.md` § Siege breakers). */
export interface SiegeBreakerRow {
  role: string;
  species: string;
  members: number;
  /** `late_raid`: with a raid only while the schedule brings no sieges (the ram's pair). */
  kinds: readonly ('siege' | 'raid' | 'late_raid')[];
  /** The first season the role can come, by peril 0 to 4; null: never. */
  from: readonly ({ year: number; season: number; day?: number } | null)[];
  renown: number;
}

export const RAM_ROLE = 'ram';
export const PICKLOCK_ROLE = 'picklock';
/** The trophy a dropped ram leaves: a log of oak (design § 5, Trophies). */
const RAM_LOG = { item: 'log', material: 'oak' } as const;

/**
 * The breaker roles that join a party of `kind` warned of (or arriving) at `tick`: those whose
 * row's first season for the schedule peril (18 § Schedule peril: the region's peril and the steps
 * renown has taken it, as trollkin and hexers read it) has come and whose renown floor the fortress
 * has reached. `serene_vale` never sees breakers; a role that comes with a `late_raid` comes with a
 * raid only while the schedule brings no sieges (`sieges`), one that comes with a `raid` with any.
 */
export function breakersFor(registry: Registry, kind: string, schedulePeril: number, tick: number, renown: number,
  traits: readonly string[], sieges: boolean): string[] {
  if (traits.includes('serene_vale') || (kind !== 'siege' && kind !== 'raid')) return [];
  const column = Math.min(4, Math.max(0, schedulePeril));
  const rows = breakerRows(registry);
  const out: string[] = [];
  for (const row of rows) {
    const comes = kind === 'siege' ? row.kinds.includes('siege')
      : row.kinds.includes('raid') || (row.kinds.includes('late_raid') && !sieges);
    if (!comes) continue;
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

/**
 * 18 § Siege breakers, the picklock (T-823): a picked lock buys its party no new stay. The loiter
 * after the loiter in which a lock gave (at a second line, or at the gate locked again) goes on
 * with that loiter's clock and hold, so a raid's loiters at its locks last at most its one loiter
 * and the hold. Called at each loiter think.
 */
export function resumeLoiter(P: Party): void {
  const resume = P.loiterResume;
  if (resume === undefined || P.state !== 'loiter' || P.stateSince <= resume.since) return;
  P.stateSince = resume.since;
  P.loiterHold = { since: resume.since, ticks: resume.hold };
  delete P.loiterResume;
}

/** The ticks breaker work has added to the current loiter's time. */
export function loiterHeld(P: Party): number {
  return P.loiterHold !== undefined && P.loiterHold.since === P.stateSince ? P.loiterHold.ticks : 0;
}

/**
 * The faces a breaker works. `walls`: built walls and fortifications too, on a second pass where
 * no door serves (the ram). `door`: the doors (and hatches) it can work, every one when absent.
 * `hatches`: locked hatches are faces too (the picklock; for every other breaker they hold).
 */
export interface BreachFaces {
  readonly walls: boolean;
  readonly door?: (b: BuildingView) => boolean;
  readonly hatches?: boolean;
}

const RAM_FACES: BreachFaces = { walls: true };

/** The picklock's faces: a locked door or hatch whose lock is not metal. */
function pickFaces(registry: Registry): BreachFaces {
  return { walls: false, hatches: true, door: (b) => pickTicksOf(b, registry) > 0 };
}

/**
 * A face a breaker can work: a door locked against the party, a locked hatch (`faces.hatches`), or
 * (`walls`, this pass) a built wall or fortification.
 */
function faceAt(t: TileIndex, walls: boolean, faces: BreachFaces, buildings: BuildingsReader, ctx: TickContext): { id: EntityId; kind: 'door' | 'wall' | 'hatch' } | null {
  const id = buildings.at(t);
  if (id === 0) return null;
  const b = buildings.get(id);
  if (b === undefined || b.state !== 'built') return null;
  if (buildings.doorAt(t)) {
    if (ctx.readers.pathing.passable(t, 'walker')) return null;
    return faces.door === undefined || faces.door(b) ? { id, kind: 'door' } : null;
  }
  if (faces.hatches === true && buildings.lockedHatchAt(t)) return faces.door === undefined || faces.door(b) ? { id, kind: 'hatch' } : null;
  if (walls && RAM_BREAKS.has(b.typeId) && ctx.world.map.hasFlag(t, TileFlag.Constructed)) return { id, kind: 'wall' };
  return null;
}

/**
 * A face that shuts the party (walker region `want`) out of somewhere: beside it on its level is a
 * passable tile of another walker region; for a hatch, the hatch's own tile or the stair below it is.
 */
function shutsAway(face: TileIndex, want: number, ctx: TickContext, kind: 'door' | 'wall' | 'hatch' = 'door'): boolean {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  if (kind === 'hatch') {
    const below = map.below(face);
    const other = (l: number): boolean => l !== 0 && l !== want;
    return other(pathing.labelOf(face, 'walker')) || (below >= 0 && other(pathing.labelOf(below, 'walker')));
  }
  const z = map.zOf(face);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = map.xOf(face) + dx, y = map.yOf(face) + dy;
      if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
      const label = pathing.labelOf(map.index(x, y, z), 'walker');
      if (label !== 0 && label !== want) return true;
    }
  }
  return false;
}

/** A stair the hatch over `t` closes: `t` holds stairs up (or up and down). */
function stairUp(t: TileIndex, ctx: TickContext): boolean {
  const kind = ctx.world.map.kindAt(t);
  return kind === TileKind.StairsUp || kind === TileKind.StairsUpDown;
}

/**
 * The face between a party and its goal that a breaker of `cls` standing at `crewPos` can work:
 * a search outward from the goal along a walker's steps and through the faces in the way, until a
 * face that shuts the party out of somewhere has beside it, on its level, a tile of the party's
 * region that the breaker can reach (for a hatch, also its own tile or the stair below it). Doors
 * first (the door the party stands at); built walls only where no door serves (`faces.walls`).
 * Null when none is found within `BREACH_SEARCH_LIMIT` tiles.
 */
export function planBreach(P: Party, crewPos: TileIndex, cls: MovementClass, faces: BreachFaces, ctx: TickContext): Omit<BreachPlan, 'plannedTick' | 'working'> | null {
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
  const hatches = faces.hatches === true;
  const standable = (t: TileIndex): boolean => pathing.labelOf(t, 'walker') === want && pathing.passable(t, cls) && pathing.labelOf(t, cls) === crewLabel;
  for (const pass of faces.walls ? [false, true] : [false]) {
    const seen = new Set<TileIndex>([target]);
    let frontier: TileIndex[] = [target];
    let visited = 0;
    while (frontier.length > 0 && visited < BREACH_SEARCH_LIMIT) {
      const next: TileIndex[] = [];
      for (let k = 0; k < frontier.length && visited < BREACH_SEARCH_LIMIT; k += 1) {
        const cur = frontier[k] as TileIndex;
        visited += 1;
        const face = cur === target ? null : faceAt(cur, pass, faces, buildings, ctx);
        // A face worth breaking stands between the party and somewhere it cannot go: a gate door
        // whose both sides the party already holds (the second door of a broken gatehouse) is not.
        if (face !== null && shutsAway(cur, want, ctx, face.kind)) {
          const z = map.zOf(cur);
          const stands: TileIndex[] = [];
          // A hatch is worked from on it, or from the stair below it.
          if (face.kind === 'hatch') {
            if (standable(cur)) stands.push(cur);
            const below = map.below(cur);
            if (below >= 0 && standable(below)) stands.push(below);
          }
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const x = map.xOf(cur) + dx, y = map.yOf(cur) + dy;
              if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
              const t = map.index(x, y, z);
              if (standable(t)) stands.push(t);
            }
          }
          // Cardinal sides first: a breaker works a face it stands square to (a hatch's own tile and
          // its stair stand square to it).
          const square = (t: TileIndex): number => (map.xOf(t) === map.xOf(cur) || map.yOf(t) === map.yOf(cur) ? 0 : 1);
          if (face.kind !== 'hatch') stands.sort((a, b) => square(a) - square(b) || a - b);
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
            if (!open || faceAt(t, pass, faces, buildings, ctx) !== null) neighbours.push(t);
          }
        }
        // A locked hatch over a stair: the stair's way up goes through it (the picklock's search).
        if (hatches && open && stairUp(cur, ctx)) {
          const up = map.above(cur);
          if (up >= 0 && faceAt(up, pass, faces, buildings, ctx)?.kind === 'hatch') neighbours.push(up);
        }
        // From a hatch, the stair it closes.
        if (hatches && face?.kind === 'hatch') {
          const below = map.below(cur);
          if (below >= 0) neighbours.push(below);
        }
        neighbours.sort((a, b) => a - b);
        for (const j of neighbours) {
          if (seen.has(j)) continue;
          seen.add(j);
          // A hatch is passable on its level: it is a face before it is the party's ground.
          if (hatches && faceAt(j, pass, faces, buildings, ctx)?.kind === 'hatch') {
            next.push(j);
          } else if (pathing.passable(j, 'walker')) {
            // The party's own side is where the search ends, not a way through.
            if (pathing.labelOf(j, 'walker') !== want) next.push(j);
          } else if (faceAt(j, pass, faces, buildings, ctx) !== null) {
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

/** A member of the role stands: alive, awake, not caged and not running (the Threats panel's line). */
export function breakerStanding(entities: TickContext['world']['entities'], party: Party, role: string): boolean {
  return party.members.some((id) => entities.get(id, C.Hostile)?.role === role && standing(entities, id));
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

/** The walker region a party holds: its leader's, else `pos`'s. */
function partyLabel(P: Party, pos: TileIndex, ctx: TickContext): number {
  const leaderAt = positionOf(P.leaderId, ctx);
  return ctx.readers.pathing.labelOf(leaderAt >= 0 ? leaderAt : pos, 'walker');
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
  const want = partyLabel(P, pos, ctx);
  const gone = plan !== undefined && plan.targetId !== 0 && ((ctx.readers.has('14') &&
    ctx.readers.of<BuildingsReader>('14').get(plan.targetId)?.state !== 'built') || !shutsAway(plan.tile, want, ctx));
  if (m === lead && (plan === undefined || gone || (plan.targetId === 0 && ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS))) {
    const cls = entities.get(m, C.Motion)?.movementClass ?? 'large';
    const found = planBreach(P, pos, cls, RAM_FACES, ctx);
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

/** A face plan for a picklock that found none: it looks again after `BREACH_REPLAN_TICKS`. */
function noFace(kind: BreachPlan['kind'], plannedTick: number): BreachPlan {
  return { targetId: 0, tile: -1, stands: [], kind, plannedTick, working: false };
}

/**
 * 18 § Siege breakers, the picklock (T-823): while its party's goal is shut away, it walks on
 * purpose to the lock between them (a door or hatch that is not metal) and picks it, a tick of work
 * on each think beside it, `pickTicksOf` in all; then the lock is open (`LockPicked`, and 14 sets
 * the door `open`), and it looks for the next. On its way it may stop at another locked door it
 * comes by and pick that one instead (the wrong door). Heard at work (`listen`), it may run. True
 * when this was its think; false leaves it to follow its party.
 */
export function picklockThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, targets?: readonly FortressTarget[]): boolean {
  if (H.role !== PICKLOCK_ROLE || !ctx.readers.has('14')) return false;
  const plans = (P.breach ??= {});
  let plan = plans[PICKLOCK_ROLE];
  if (P.goalUnreachable !== true || P.state === 'retreat') {
    if (plan !== undefined) plan.working = false;
    return false;
  }
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const faces = pickFaces(ctx.registry);
  const want = partyLabel(P, pos, ctx);
  // A lock that is open now (picked, or opened by the fortress), or that no longer shuts the party
  // out of anywhere, is given up and the next looked for.
  const gone = plan !== undefined && plan.targetId !== 0 &&
    (faceAt(plan.tile, false, faces, buildings, ctx)?.id !== plan.targetId || !shutsAway(plan.tile, want, ctx, plan.kind));
  if (plan === undefined || gone || (plan.targetId === 0 && ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS)) {
    const cls = ctx.world.entities.get(m, C.Motion)?.movementClass ?? 'walker';
    const found = planBreach(P, pos, cls, faces, ctx);
    plan = found === null ? noFace('door', ctx.tick) : { ...found, plannedTick: ctx.tick, working: false };
    plans[PICKLOCK_ROLE] = plan;
  }
  if (plan.targetId === 0) return false;
  const map = ctx.world.map;
  const beside = (t: TileIndex): boolean => t >= 0 && map.zOf(t) === map.zOf(plan.tile) && chebyshevDist(t, plan.tile, map) <= 1;
  const atStand = beside(pos) || (plan.kind === 'hatch' && pos === map.below(plan.tile));
  if (!atStand) {
    plan.working = false;
    const wrong = wrongDoorBeside(m, pos, plan, want, faces, buildings, ctx);
    if (wrong !== null) {
      plans[PICKLOCK_ROLE] = wrong;
      return true;
    }
    const outcome = ctx.world.services.movement?.walkTo(m, plan.stands[0] as TileIndex, 'combat', ctx);
    // A stand it cannot come to: the lock is looked for again later.
    if (outcome === 'unreachable') plans[PICKLOCK_ROLE] = noFace(plan.kind, ctx.tick);
    return true;
  }
  const b = buildings.get(plan.targetId);
  if (b === undefined) return false;
  plan.working = true;
  plan.done = (plan.done ?? 0) + 1;
  holdLoiter(P);
  if (listen(m, H, P, plan, b, pos, ctx, targets ?? fortressTargets(ctx), buildings)) return true;
  if (plan.done < pickTicksOf(b, ctx.registry)) return true;
  ctx.emit({ type: 'LockPicked', partyId: H.partyId, id: m, doorId: plan.targetId, tile: plan.tile, kind: plan.kind,
    material: materialId(b, ctx.registry), ...(plan.wrong === true ? { wrong: true } : {}) });
  plans[PICKLOCK_ROLE] = noFace(plan.kind, ctx.tick - BREACH_REPLAN_TICKS + PICK_REPLAN_TICKS);
  // The next loiter goes on with this one's clock (`resumeLoiter`).
  if (P.state === 'loiter') P.loiterResume = { since: P.stateSince, hold: loiterHeld(P) };
  // An open lock may open the way a failed walk could not take: the loiter rechecks the goal.
  if (P.walkUnreachable === true) P.walkUnreachable = false;
  return true;
}

function materialId(b: BuildingView, registry: Registry): string {
  return registry.table<{ id: string }>('materials').byIndex(b.material)?.id ?? '';
}

/**
 * A multiplicative hash of the picklock and a door (18 § Morale, Nerve draws its spread so too):
 * whether it stops at that door on its way. No draw on this system's stream.
 */
function takesWrongDoor(m: EntityId, door: EntityId): boolean {
  return (Math.imul(m ^ Math.imul(door, 0x9e3779b1), 0x85ebca6b) >>> 0) % WRONG_DOOR_ODDS === 0;
}

/**
 * 18 § Siege breakers, the picklock's wrong door: walking to its lock, it comes beside (on its level)
 * another locked door or hatch it can pick, which shuts its party out of somewhere, and stops to
 * pick that one: a tomb's, a pen's, a store's. One door in `WRONG_DOOR_ODDS`, by the picklock's id
 * and the door's. Null when it walks on.
 */
function wrongDoorBeside(m: EntityId, pos: TileIndex, plan: BreachPlan, want: number, faces: BreachFaces, buildings: BuildingsReader, ctx: TickContext): BreachPlan | null {
  if (plan.wrong === true) return null;
  const map = ctx.world.map;
  const z = map.zOf(pos);
  if (ctx.readers.pathing.labelOf(pos, 'walker') !== want) return null;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = map.xOf(pos) + dx, y = map.yOf(pos) + dy;
      if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
      const t = map.index(x, y, z);
      const face = faceAt(t, false, faces, buildings, ctx);
      if (face === null || face.id === plan.targetId || !takesWrongDoor(m, face.id) || !shutsAway(t, want, ctx, face.kind)) continue;
      return { targetId: face.id, tile: t, stands: [pos], kind: face.kind, plannedTick: ctx.tick, working: false, wrong: true };
    }
  }
  return null;
}

/**
 * 18 § Siege breakers, the picklock heard: a conscious fortress dwarf or a guard animal (a tame
 * animal trained for war or hunting, as 18 § Stealth's spotters) within `PICK_HEAR_RADIUS` of the
 * lock, on its level or one either side, hears it at work; farther by `CANDLE_SPOT_BONUS` when the
 * lock, the picklock or the listener stands in comfort light (a candle at the gate, as with
 * thieves). A guard animal barks and the picklock loses its nerve and runs (`LockPickHeard` by
 * `dog`); a soldier (a squad's dwarf) raises the cry, and it runs (`soldier`); a dwarf who hears it
 * in the light sees it at the lock, and it runs too (`light`); a civilian in the dark only hears
 * it, once a lock (`dwarf`, the alert line). True when it ran.
 */
function listen(m: EntityId, H: Hostile, P: Party, plan: BreachPlan, b: BuildingView, pos: TileIndex,
  ctx: TickContext, targets: readonly FortressTarget[], buildings: BuildingsReader): boolean {
  const map = ctx.world.map;
  const lx = map.xOf(plan.tile), ly = map.yOf(plan.tile), lz = map.zOf(plan.tile);
  let litHere: boolean | null = null;
  const lit = (): boolean => (litHere ??= buildings.comfortLightAt(plan.tile) || buildings.comfortLightAt(pos));
  let dwarf: FortressTarget | null = null;
  let dog: FortressTarget | null = null;
  let soldier: FortressTarget | null = null;
  for (const t of targets) {
    if ((!t.dwarf && !t.guard) || Math.abs(t.z - lz) > 1 || t.id === m) continue;
    const d = Math.max(Math.abs(t.x - lx), Math.abs(t.y - ly));
    if (d > PICK_HEAR_RADIUS + CANDLE_SPOT_BONUS) continue;
    if (d > PICK_HEAR_RADIUS && !lit() && !buildings.comfortLightAt(t.tile)) continue;
    if (t.guard) { dog = t; break; }
    if (t.soldier) soldier ??= t;
    dwarf ??= t;
  }
  if (dog === null && dwarf === null) return false;
  const by = dog !== null ? 'dog' : soldier !== null ? 'soldier' : lit() ? 'light' : 'dwarf';
  if (by === 'dwarf' && plan.heard === true) return false;
  plan.heard = true;
  ctx.emit({ type: 'LockPickHeard', partyId: H.partyId, id: m, doorId: plan.targetId, tile: plan.tile, kind: plan.kind,
    material: materialId(b, ctx.registry), by });
  if (by === 'dwarf') return false;
  plan.working = false;
  loseNerve(m, H, P, pos, ctx);
  return true;
}
