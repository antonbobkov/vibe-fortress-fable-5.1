/**
 * Siege breakers: `02-systems/18-threats-monsters-and-raids.md` § Siege breakers,
 * `03-content/threat-schedules.md` § Siege breakers. The roles a party comes with (a content row
 * each), the face a breaker works, the hold its work puts on the loiter clock, the ram (T-822) and
 * the picklock (T-823). The pieces every role shares are `breakersFor`, `planBreach`, `holdLoiter`
 * and `loiterHeld`.
 */

import { t1879 } from '@core/t1879';
import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import { isBodiless } from '@core/species-flags';
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { pickTicksOf, RAM_BREAKS } from '@systems/buildings/breaking';
import { CANDLE_SPOT_BONUS } from '@systems/buildings/constants';
import type { BuildingsReader, BuildingView } from '@systems/buildings/reader';
import type { ItemsReader } from '@systems/items/reader';
import { TerrainFacts } from '@systems/terrain/facts';
import { chebyshevDist, fortressTargets, hearthGoalTarget, loseNerve, positionOf, type FortressTarget } from './ai';
import { countCasualty } from './morale';
import {
  ARRIVAL_TICKS,
  BREACH_REPLAN_TICKS,
  BREACH_SEARCH_LIMIT,
  BREAKER_HOLD_DAYS,
  DEFACE_TICKS,
  PICK_HEAR_RADIUS,
  PICK_REPLAN_TICKS,
  ROCKGNAW_DRIVE_RADIUS,
  ROCKGNAW_LOOSE_RADIUS,
  ROCKGNAW_LOOSE_TICKS,
  ROCKGNAW_SLIP_ODDS,
  ROCKGNAW_TICKS_MAX,
  ROCKGNAW_TICKS_MIN,
  ROCKGNAW_TICKS_PER_HARDNESS,
  SAPPER_DEPTH,
  SAPPER_DIG_TICKS,
  SAPPER_START_RADIUS,
  TUNNEL_CLOSE_TILES,
  TUNNEL_HEAR_RADIUS,
  TUNNEL_HEAR_RADIUS_MINER,
  TUNNEL_MAX_TILES,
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
export const SAPPER_ROLE = 'sapper';
/** T-825: the rockgnaw, a beast its driver (role `driver`) goads through rock. */
export const ROCKGNAW_ROLE = 'rockgnaw';
export const DRIVER_ROLE = 'driver';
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
  traits: readonly string[], sieges: boolean, exclude: readonly string[] = []): string[] {
  if (traits.includes('serene_vale') || (kind !== 'siege' && kind !== 'raid')) return [];
  const column = Math.min(4, Math.max(0, schedulePeril));
  const rows = breakerRows(registry);
  const out: string[] = [];
  for (const row of rows) {
    const comes = kind === 'siege' ? row.kinds.includes('siege')
      : row.kinds.includes('raid') || (row.kinds.includes('late_raid') && !sieges);
    if (!comes) continue;
    const from = row.from[column] ?? null;
    if (from === null || tick < earliestTickFromRow(from) || renown < row.renown || exclude.includes(row.role)) continue;
    out.push(row.role);
  }
  // T-825: a party brings one kind of digger, the rockgnaw before sappers (design § 5, Caps).
  return out.includes(ROCKGNAW_ROLE) ? out.filter((r) => r !== SAPPER_ROLE) : out;
}

/** A breaker role, the tick it can first come at, and its row's renown floor (`breakerPreview`). */
export interface BreakerFirst {
  readonly role: string;
  readonly tick: number;
  readonly renown: number;
}

/**
 * 18 § Siege breakers, the schedule preview: each role that can come at the schedule peril, from the
 * later of its row's first season and the day the first kind of party it comes with is possible
 * (`schedule`'s `earliestTick`), with its renown floor, soonest first (rows in table order on a tie).
 * A role whose kinds never come at this peril is left out (a peril-0 fortress meets no raid), and so is
 * every role in `serene_vale`. A `late_raid` role counts raids only while sieges never come.
 */
export function breakerPreview(registry: Registry, schedulePeril: number, traits: readonly string[],
  schedule: ReadonlyMap<string, { readonly earliestTick: number }>): BreakerFirst[] {
  if (traits.includes('serene_vale')) return [];
  const column = Math.min(4, Math.max(0, schedulePeril));
  const raid = schedule.get('raid')?.earliestTick ?? -1;
  const siege = schedule.get('siege')?.earliestTick ?? -1;
  const out: BreakerFirst[] = [];
  for (const row of breakerRows(registry)) {
    const from = row.from[column] ?? null;
    if (from === null) continue;
    const kinds: number[] = [];
    if (row.kinds.includes('siege') && siege >= 0) kinds.push(siege);
    if (raid >= 0 && (row.kinds.includes('raid') || (row.kinds.includes('late_raid') && siege < 0))) kinds.push(raid);
    if (kinds.length === 0) continue;
    out.push({ role: row.role, tick: Math.max(earliestTickFromRow(from), Math.min(...kinds)), renown: row.renown });
  }
  return out.sort((a, b) => a.tick - b.tick);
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
  if (P.firstLoiter?.since === P.stateSince) P.firstLoiter.hold = P.loiterHold.ticks;
  if (P.lineLoiter?.since === P.stateSince) P.lineLoiter.hold = P.loiterHold.ticks;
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

/**
 * 18 § Party AI, Loiter (T-861): a party has one stay at its goal. Its first loiter's clock and hold
 * are kept (`Party.firstLoiter`); a later loiter at a goal the party can reach (it came to the hearth,
 * through a broken line or after a fight, and finds no one to strike) goes on with them. Only a
 * loiter at a goal it cannot reach, a line still to break, has a clock of its own (T-822), and only
 * at a new line (T-879, `loiterAtLine`). Called at each loiter think, after the goal is checked.
 */
export function loiterAtGoal(P: Party): void {
  if (P.state !== 'loiter') return;
  if (P.goalUnreachable === true) loiterAtLine(P);
  const first = P.firstLoiter;
  if (first === undefined) {
    P.firstLoiter = { since: P.stateSince, hold: loiterHeld(P) };
    return;
  }
  if (P.goalUnreachable === true || P.stateSince <= first.since) return;
  P.stateSince = first.since;
  P.loiterHold = { since: first.since, ticks: first.hold };
  delete P.loiterResume;
}

/**
 * 18 § Party AI, Loiter (T-879): a fight buys no new stay at a line. A loiter at a goal the party
 * cannot reach, on the loiter tile its last such loiter waited at (`Party.lineLoiter`), goes on with
 * that loiter's clock and hold: the party came back to the same line from a fight, with no line
 * broken. A loiter on another tile (a line broken, the goal moved on) starts a clock of its own. The
 * loiter's tile follows the goal while that loiter lasts.
 */
function loiterAtLine(P: Party): void {
  const line = P.lineLoiter;
  if (line !== undefined && line.since === P.stateSince) {
    line.goal = P.goalTile;
    return;
  }
  if (line !== undefined && line.since < P.stateSince && line.goal === P.goalTile) {
    P.stateSince = line.since;
    P.loiterHold = { since: line.since, ticks: line.hold };
    delete P.loiterResume;
    return;
  }
  P.lineLoiter = { since: P.stateSince, hold: loiterHeld(P), goal: P.goalTile };
}

/** The ticks breaker work has added to the current loiter's time. */
export function loiterHeld(P: Party): number {
  return P.loiterHold !== undefined && P.loiterHold.since === P.stateSince ? P.loiterHold.ticks : 0;
}

/**
 * The faces a breaker works. `walls`: built walls and fortifications too, on a second pass where
 * no door serves (the ram). `door`: the doors (and hatches) it can work, every one when absent.
 * `hatches`: locked hatches are faces too (the picklock; for every other breaker they hold).
 * `bridges`: a raised drawbridge's tiles are faces too, on the walls' pass (the powder crew; for
 * every other breaker it holds).
 */
export interface BreachFaces {
  readonly walls: boolean;
  readonly door?: (b: BuildingView) => boolean;
  readonly hatches?: boolean;
  readonly bridges?: boolean;
  /**
   * A stand the breaker can work this face from, besides being of the party's ground (a ladder's
   * foot, with a landing over the wall; the catapult's sight of a face under the open sky); every
   * standable tile when absent. A face with no such stand is passed through, not taken.
   */
  readonly standFor?: (face: TileIndex, stand: TileIndex) => boolean;
}

const RAM_FACES: BreachFaces = { walls: true };

/** The picklock's faces: a locked door or hatch whose lock is not metal. */
function pickFaces(registry: Registry): BreachFaces {
  return { walls: false, hatches: true, door: (b) => pickTicksOf(b, registry) > 0 };
}

/**
 * A face a breaker can work: a door locked against the party, a locked hatch (`faces.hatches`), or
 * (`walls`, this pass) a built wall or fortification, and a raised drawbridge (`faces.bridges`).
 */
function faceAt(t: TileIndex, walls: boolean, faces: BreachFaces, buildings: BuildingsReader, ctx: TickContext): { id: EntityId; kind: 'door' | 'wall' | 'hatch' | 'bridge' } | null {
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
  if (walls && faces.bridges === true && buildings.mechanismState(id) === 'raised') return { id, kind: 'bridge' };
  return null;
}

/**
 * A face that shuts the party (walker region `want`) out of somewhere: beside it on its level is a
 * passable tile of another walker region that a walker could step to from the face once it is
 * broken (a diagonal not past a corner that blocks); for a hatch, the hatch's own tile or the stair
 * below it is.
 * A raised bridge's tile always does: the search came to it from the goal's side, over its span, and
 * its outer tile has only the channel and the party's bank beside it.
 */
function shutsAway(face: TileIndex, want: number, ctx: TickContext, kind: BreachPlan['kind'] = 'door'): boolean {
  if (kind === 'bridge') return true;
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  if (kind === 'hatch') {
    const below = map.below(face);
    const other = (l: number): boolean => l !== 0 && l !== want;
    return other(pathing.labelOf(face, 'walker')) || (below >= 0 && other(pathing.labelOf(below, 'walker')));
  }
  const z = map.zOf(face);
  const fx = map.xOf(face), fy = map.yOf(face);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = fx + dx, y = fy + dy;
      if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
      // Play-test 32: a diagonal the broken face would not let a walker take (past a corner
      // that blocks, 22 § Edges) opens nothing: a walled yard's corner once took a day of stones.
      if (dx !== 0 && dy !== 0 && (pathing.cornerBlocks(map.index(x, fy, z), 'walker') || pathing.cornerBlocks(map.index(fx, y, z), 'walker'))) continue;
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
          const kept = faces.standFor === undefined ? stands : stands.filter((t) => faces.standFor?.(cur, t) === true);
          if (kept.length > 0) return { targetId: face.id, tile: cur, stands: kept, kind: face.kind };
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

/** A member stands: alive, awake, not caged and not running. */
export function standing(entities: TickContext['world']['entities'], id: EntityId): boolean {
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
 * a log of it is left behind, and the crew are trollkin like any other from now on, but for the
 * face they were working or making for: its work stops, and the survivor leaves it and does not
 * strike it again (T-852; the design's rule that no one takes a breaker's work over).
 */
function dropRam(m: EntityId, P: Party, crew: readonly EntityId[], pos: TileIndex, ctx: TickContext): void {
  const entities = ctx.world.entities;
  const plan = P.breach?.[RAM_ROLE];
  const face = plan?.targetId ?? 0;
  for (const id of crew) {
    const H = entities.get(id, C.Hostile);
    if (H !== undefined) {
      H.role = 'warriors';
      H.breakingDoorId = 0;
      if (face !== 0) H.leftFaceId = face;
    }
  }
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
    const told = plans[RAM_ROLE]?.told;
    if (told !== undefined) plan.told = told;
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
      // Its first strike at each thing it turns to is told.
      if (plan.told !== plan.targetId) {
        plan.told = plan.targetId;
        const material = ctx.world.entities.get(plan.targetId, C.Building)?.material ?? 0;
        ctx.emit({ type: 'RamAtFace', partyId: H.partyId, id: m, tile: plan.tile, kind: plan.kind, material: ctx.registry.table<{ id: string }>('materials').byIndex(material)?.id ?? '' });
      }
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
  if (P.goalUnreachable !== true || P.state === 'retreat' || (t1879().first === true && P.state !== 'loiter')) {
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

// ---------------------------------------------------------------------------------------------
// The breach framework: diggers (T-824). A digger plans a tunnel once, from its party's ground to
// the fortress, cheapest by dig time; digs it through 03's terrain API; is heard by the dwarves;
// and when it breaks through, its party goes back to `approach` through the tunnel. The sapper is
// the first digger (soil only); the rockgnaw (T-825) digs rock, soil and ore on the same frame.
// ---------------------------------------------------------------------------------------------

/** What a digger may dig: the sapper's soil, the rockgnaw's rock, soil and ore. */
export interface DiggerKind {
  /** The material classes it digs through. */
  readonly classes: readonly string[];
  /** Ticks to dig a tile (or cut a stair through a floor); the most, where `ticksOf` gives each tile's. */
  readonly digTicks: number;
  /** Ticks to dig the tile `t` (its material), when they differ by tile. */
  readonly ticksOf?: (t: TileIndex, ctx: TickContext) => number;
  /** The party's ground a tunnel may start from (and the tile it is planned from); every tile of it when absent. */
  readonly startsOn?: (t: TileIndex, ctx: TickContext) => boolean;
}

export const SAPPER_DIGS: DiggerKind = { classes: ['soil'], digTicks: SAPPER_DIG_TICKS };

/**
 * 18 § Siege breakers, the rockgnaw (T-825): natural rock, soil, ore and gems, `ROCKGNAW_TICKS_PER_HARDNESS`
 * ticks a point of the material's hardness, from three hours (soil, chalk) to six (granite and harder).
 */
export const ROCKGNAW_DIGS: DiggerKind = {
  classes: ['soil', 'stone', 'ore', 'gem'],
  digTicks: ROCKGNAW_TICKS_MAX,
  ticksOf: (t, ctx) => Math.min(ROCKGNAW_TICKS_MAX, Math.max(ROCKGNAW_TICKS_MIN,
    ROCKGNAW_TICKS_PER_HARDNESS * terrainFacts(ctx.registry).hardnessOf(ctx.world.map.materialAt(t)))),
  // It is driven in from the open: a party already in the fortress does not set it to a tunnel.
  startsOn: (t, ctx) => ctx.world.map.hasFlag(t, TileFlag.Outdoor),
};

/** Ticks a digger of `kind` takes over the tile `t`. */
function ticksAt(kind: DiggerKind, t: TileIndex, ctx: TickContext): number {
  return kind.ticksOf === undefined ? kind.digTicks : kind.ticksOf(t, ctx);
}

const factsByRegistry = new WeakMap<Registry, TerrainFacts>();
function terrainFacts(registry: Registry): TerrainFacts {
  let facts = factsByRegistry.get(registry);
  if (facts === undefined) {
    facts = new TerrainFacts(registry);
    factsByRegistry.set(registry, facts);
  }
  return facts;
}

/**
 * 18 § Siege breakers, diggers: a fluid the Gloam have seen beside `t` (on its level, the four
 * sides, or above it): a fluid on an outdoor tile (a moat, the brook). Water behind a wall they
 * cannot see is not seen, and a tunnel may dig into it.
 */
function seenFluidBeside(t: TileIndex, map: Map3D): boolean {
  const x = map.xOf(t), y = map.yOf(t), z = map.zOf(t);
  for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]] as const) {
    if (!map.inBounds(x + dx, y + dy, z + dz)) continue;
    const n = map.index(x + dx, y + dy, z + dz);
    if (map.fluidLevelAt(n) > 0 && map.hasFlag(n, TileFlag.Outdoor)) return true;
  }
  return false;
}

/**
 * A tile a digger may dig: a natural wall (never a construction) of a class it digs, not
 * deepsilver, not wardstone, holding no fluid and with no fluid it has seen beside it.
 */
export function diggable(t: TileIndex, kind: DiggerKind, ctx: TickContext): boolean {
  const map = ctx.world.map;
  if (map.kindAt(t) !== TileKind.Wall || map.hasFlag(t, TileFlag.Constructed)) return false;
  const material = map.materialAt(t);
  const facts = terrainFacts(ctx.registry);
  if (!kind.classes.includes(facts.classOf(material)) || facts.isDeepsilver(material) || facts.isWardstone(material)) return false;
  if (map.fluidLevelAt(t) > 0 || map.zOf(t) === 0) return false;
  return !seenFluidBeside(t, map);
}

/**
 * A stair may be cut on `t` (to go down or up from it, or into it from beside): a natural floor or
 * stair with no building on it. A paved (built) floor holds.
 */
function stairable(t: TileIndex, ctx: TickContext, buildings: BuildingsReader | null): boolean {
  const map = ctx.world.map;
  if (map.hasFlag(t, TileFlag.Constructed) || (buildings !== null && buildings.at(t) !== 0)) return false;
  const k = map.kindAt(t);
  return k === TileKind.Floor || k === TileKind.StairsUp || k === TileKind.StairsDown || k === TileKind.StairsUpDown;
}

/**
 * The walker regions of the fortress side: a search from the goal outward along a walker's steps
 * and through every door and hatch, stopping at the party's own region (`want`). A digger breaks
 * into any of them.
 */
function fortressLabels(goal: TileIndex, want: number, ctx: TickContext, buildings: BuildingsReader | null): Set<number> {
  const pathing = ctx.readers.pathing;
  const map = ctx.world.map;
  const labels = new Set<number>();
  const door = (t: TileIndex): boolean => buildings !== null && (buildings.doorAt(t) || buildings.lockedHatchAt(t));
  const seen = new Set<TileIndex>([goal]);
  let frontier: TileIndex[] = [goal];
  let visited = 0;
  while (frontier.length > 0 && visited < BREACH_SEARCH_LIMIT) {
    const next: TileIndex[] = [];
    for (const cur of frontier) {
      if (visited >= BREACH_SEARCH_LIMIT) break;
      visited += 1;
      const open = pathing.passable(cur, 'walker');
      const neighbours: TileIndex[] = [];
      if (open) {
        const label = pathing.labelOf(cur, 'walker');
        if (label === want) continue;
        if (label !== 0) labels.add(label);
        for (const [to] of pathing.edges(cur, 'walker')) neighbours.push(to);
      }
      const z = map.zOf(cur);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const x = map.xOf(cur) + dx, y = map.yOf(cur) + dy;
          if ((dx === 0 && dy === 0) || !map.inBounds(x, y, z)) continue;
          const t = map.index(x, y, z);
          // From a door every side is a way on; from open ground, a door beside it.
          if ((!open && pathing.passable(t, 'walker')) || door(t)) neighbours.push(t);
        }
      }
      // A locked hatch over a stair, and the stair below a hatch.
      if (open && stairUp(cur, ctx)) {
        const up = map.above(cur);
        if (up >= 0 && door(up)) neighbours.push(up);
      }
      if (!open && door(cur)) {
        const below = map.below(cur);
        if (below >= 0) neighbours.push(below);
      }
      for (const j of neighbours) {
        if (seen.has(j)) continue;
        seen.add(j);
        if (pathing.passable(j, 'walker') || door(j)) next.push(j);
      }
    }
    frontier = next;
  }
  return labels;
}

/** A binary heap of [cost, tile], least cost first and then least tile (a stable order). */
class TileHeap {
  private readonly items: [number, TileIndex][] = [];
  get size(): number { return this.items.length; }
  private less(a: [number, TileIndex], b: [number, TileIndex]): boolean { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); }
  push(cost: number, tile: TileIndex): void {
    const items = this.items;
    items.push([cost, tile]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less((items[i] as [number, TileIndex]), (items[parent] as [number, TileIndex]))) break;
      [items[i], items[parent]] = [(items[parent] as [number, TileIndex]), (items[i] as [number, TileIndex])];
      i = parent;
    }
  }
  pop(): [number, TileIndex] {
    const items = this.items;
    const top = (items[0] as [number, TileIndex]);
    const last = (items.pop() as [number, TileIndex]);
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < items.length && this.less((items[l] as [number, TileIndex]), (items[m] as [number, TileIndex]))) m = l;
        if (r < items.length && this.less((items[r] as [number, TileIndex]), (items[m] as [number, TileIndex]))) m = r;
        if (m === i) break;
        [items[i], items[m]] = [(items[m] as [number, TileIndex]), (items[i] as [number, TileIndex])];
        i = m;
      }
    }
    return top;
  }
}

/** Whether moving from `from` to `to` on a route takes work: digging a wall, or cutting a stair between levels. */
function moveWorks(from: TileIndex, to: TileIndex, map: Map3D): boolean {
  return map.kindAt(to) === TileKind.Wall || map.zOf(from) !== map.zOf(to);
}

/**
 * 18 § Siege breakers, diggers (T-824): the tunnel a digger of `kind` plans from `seed` (its party's
 * loiter tile, or where it stands): the cheapest by dig time from a tile of its party's ground
 * within `SAPPER_START_RADIUS` of the seed to a tile of the fortress side (`fortressLabels`), by
 * the four sides on a level and by stairs cut up or down, within `SAPPER_DEPTH` levels of the
 * seed's, through walls it may dig (`diggable`). A stair is cut only from a natural floor or stair
 * with no building on it, so a paved floor stops a tunnel going down. Null when none is found
 * within `BREACH_SEARCH_LIMIT` tiles and `TUNNEL_MAX_TILES` tiles of digging.
 */
export function planTunnel(P: Party, seed: TileIndex, kind: DiggerKind, ctx: TickContext): TileIndex[] | null {
  const pathing = ctx.readers.pathing;
  const map = ctx.world.map;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const want = pathing.labelOf(seed, 'walker');
  if (want === 0 || (kind.startsOn !== undefined && !kind.startsOn(seed, ctx))) return null;
  const leaderPos = positionOf(P.leaderId, ctx);
  const goal = hearthGoalTarget(leaderPos >= 0 ? leaderPos : seed, buildings, ctx);
  if (pathing.labelOf(goal, 'walker') === want) return null;
  const fortress = fortressLabels(goal, want, ctx, buildings);
  if (fortress.size === 0) return null;
  const z0 = map.zOf(seed);
  const ground = (t: TileIndex): boolean => pathing.passable(t, 'walker') && pathing.labelOf(t, 'walker') === want &&
    chebyshevDist(t, seed, map) <= SAPPER_START_RADIUS && map.zOf(t) === z0 && (kind.startsOn === undefined || kind.startsOn(t, ctx));
  const inside = (t: TileIndex): boolean => pathing.passable(t, 'walker') && fortress.has(pathing.labelOf(t, 'walker'));
  const maxCost = TUNNEL_MAX_TILES * kind.digTicks + SAPPER_START_RADIUS * 4;
  const cost = new Map<TileIndex, number>([[seed, 0]]);
  const prev = new Map<TileIndex, TileIndex>();
  // A tile is ground (the party's own, walked), dug (a wall the tunnel goes through) or the end.
  const dug = new Set<TileIndex>();
  const heap = new TileHeap();
  heap.push(0, seed);
  let visited = 0;
  let end: TileIndex = -1;
  while (heap.size > 0 && visited < BREACH_SEARCH_LIMIT) {
    const [c, cur] = heap.pop();
    if (c !== cost.get(cur)) continue;
    visited += 1;
    if (cur !== seed && inside(cur) && !dug.has(cur)) {
      end = cur;
      break;
    }
    const onGround = !dug.has(cur);
    const relax = (to: TileIndex, step: number, isDug: boolean): void => {
      const nc = c + step;
      if (nc > maxCost) return;
      const old = cost.get(to);
      if (old !== undefined && old <= nc) return;
      cost.set(to, nc);
      prev.set(to, cur);
      if (isDug) dug.add(to);
      else dug.delete(to);
      heap.push(nc, to);
    };
    const x = map.xOf(cur), y = map.yOf(cur), z = map.zOf(cur);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const n = map.index(x + dx, y + dy, z);
      if (onGround && ground(n)) relax(n, 1, false);
      else if (!onGround && inside(n)) relax(n, 0, false);
      else if (diggable(n, kind, ctx)) relax(n, ticksAt(kind, n, ctx), true);
    }
    // A stair cut down or up: from a dug tile, or from a natural floor of the party's ground.
    if (!onGround || stairable(cur, ctx, buildings)) {
      for (const n of [map.below(cur), map.above(cur)]) {
        if (n < 0 || Math.abs(map.zOf(n) - z0) > SAPPER_DEPTH) continue;
        if (diggable(n, kind, ctx)) relax(n, ticksAt(kind, n, ctx), true);
        else if (!onGround && inside(n) && stairable(n, ctx, buildings)) relax(n, ticksAt(kind, n, ctx), false);
      }
    }
  }
  if (end < 0) return null;
  const route: TileIndex[] = [end];
  for (let t = end; prev.has(t);) {
    t = (prev.get(t) as TileIndex);
    route.push(t);
  }
  route.reverse();
  // The route starts on the last tile of the party's ground: the walk there is the digger's own.
  let first = 0;
  for (let i = 1; i < route.length; i += 1) if (!moveWorks((route[i - 1] as TileIndex), (route[i] as TileIndex), map) && ground((route[i] as TileIndex))) first = i;
  return route.slice(first);
}

/** A digger's moves still to work, from `plan.step` to the end. */
function workLeft(plan: BreachPlan, map: Map3D): number {
  const route = plan.route ?? [];
  let left = 0;
  for (let i = Math.max(1, plan.step ?? 1); i < route.length; i += 1) if (moveWorks((route[i - 1] as TileIndex), (route[i] as TileIndex), map)) left += 1;
  return left;
}

/**
 * Dig `to` from `from` (03's terrain API, as a pick would leave it, dropping nothing): a wall on
 * the level becomes a floor of its material; between levels both tiles become stairs, keeping a
 * stair they had the other way.
 */
function cutTunnel(from: TileIndex, to: TileIndex, ctx: TickContext): void {
  const map = ctx.world.map;
  if (map.zOf(from) === map.zOf(to)) {
    if (map.kindAt(to) !== TileKind.Wall) return;
    // A smoothed or engraved wall dug through is a rough floor (T-825: the rockgnaw's tunnel into a hall).
    if (map.hasFlag(to, TileFlag.Engraved)) ctx.terrain.defaceEngraving?.(to);
    if (map.hasFlag(to, TileFlag.Smoothed)) ctx.terrain.setFlag(to, TileFlag.Smoothed, false);
    ctx.terrain.setKind(to, TileKind.Floor, map.materialAt(to));
    return;
  }
  const down = map.zOf(to) < map.zOf(from);
  const leads = (t: TileIndex, up: boolean): TileKind => {
    const k = map.kindAt(t);
    const other = up ? k === TileKind.StairsDown || k === TileKind.StairsUpDown : k === TileKind.StairsUp || k === TileKind.StairsUpDown;
    return other ? TileKind.StairsUpDown : up ? TileKind.StairsUp : TileKind.StairsDown;
  };
  ctx.terrain.setKind(from, leads(from, !down), map.materialAt(from));
  ctx.terrain.setKind(to, leads(to, down), map.materialAt(to));
}

/** The plan of a digger with no tunnel to dig: it looks again after `BREACH_REPLAN_TICKS`. */
function noTunnel(plannedTick: number): BreachPlan {
  return { targetId: 0, tile: -1, stands: [], kind: 'tunnel', plannedTick, working: false };
}

/** A tunnel plan still holds: its next tile can still be dug (or is open) and its end is still the fortress's. */
function tunnelHolds(plan: BreachPlan, want: number, kind: DiggerKind, ctx: TickContext): boolean {
  const route = plan.route ?? [];
  const step = plan.step ?? 1;
  const end = route[route.length - 1];
  if (end === undefined || !ctx.readers.pathing.passable(end, 'walker')) return false;
  if (step >= route.length) return true;
  const next = (route[step] as TileIndex);
  if (ctx.readers.pathing.labelOf(end, 'walker') === want) return false;
  const map = ctx.world.map;
  return map.kindAt(next) !== TileKind.Wall ? !map.hasFlag(next, TileFlag.Constructed) : diggable(next, kind, ctx);
}

/**
 * 18 § Siege breakers, digging heard: a conscious fortress dwarf within `TUNNEL_HEAR_RADIUS` of
 * the face (in every direction: the rock carries it), or one with the mining labor within
 * `TUNNEL_HEAR_RADIUS_MINER`. The first hearing is an alert (`TunnelHeard`), with the tunnel then
 * drawn on the map; once `TUNNEL_CLOSE_TILES` or fewer tiles are left and someone hears it, a
 * danger line (`TunnelClose`), each once a tunnel.
 */
function soundTunnel(m: EntityId, H: Hostile, plan: BreachPlan, face: TileIndex, ctx: TickContext, targets: readonly FortressTarget[], role: string): void {
  if (plan.close === true) return;
  const map = ctx.world.map;
  const fx = map.xOf(face), fy = map.yOf(face), fz = map.zOf(face);
  const mining = ctx.registry.hasTable('labors') ? ctx.registry.table('labors').index('mining') : -1;
  let by: 'dwarf' | 'miner' | null = null;
  for (const t of targets) {
    if (!t.dwarf) continue;
    const d = Math.max(Math.abs(t.x - fx), Math.abs(t.y - fy), Math.abs(t.z - fz));
    if (d <= TUNNEL_HEAR_RADIUS) { by = 'dwarf'; break; }
    if (d <= TUNNEL_HEAR_RADIUS_MINER && mining >= 0 && by === null) {
      const labors = ctx.world.entities.get(t.id, C.Labors);
      if (labors !== undefined && (((labors.enabled[mining >> 3] ?? 0) as number) & (1 << (mining & 7))) !== 0) by = 'miner';
    }
  }
  if (by === null) return;
  const route = plan.route ?? [];
  const into = route[route.length - 1] ?? -1;
  const left = workLeft(plan, map);
  if (left <= TUNNEL_CLOSE_TILES) {
    plan.heard = true;
    plan.close = true;
    ctx.emit({ type: 'TunnelClose', partyId: H.partyId, id: m, tile: face, into, left, by, ...diggerField(role) });
  } else if (plan.heard !== true) {
    plan.heard = true;
    ctx.emit({ type: 'TunnelHeard', partyId: H.partyId, id: m, tile: face, into, by, ...diggerField(role) });
  }
}

/**
 * 18 § Siege breakers, the sapper (T-824): while its party's goal is shut away and it is not
 * retreating, the first sapper of the party that stands digs the party's tunnel (`digThink`); the
 * other follows its party, and takes the tunnel over if the first falls. True when this was its
 * think; false leaves it to follow its party.
 */
export function sapperThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, targets?: readonly FortressTarget[]): boolean {
  if (H.role !== SAPPER_ROLE) return false;
  const entities = ctx.world.entities;
  const digger = P.members.find((id) => entities.get(id, C.Hostile)?.role === SAPPER_ROLE && standing(entities, id));
  if (digger !== m) return false;
  return digThink(m, H, P, pos, SAPPER_ROLE, SAPPER_DIGS, ctx, targets);
}

/**
 * 18 § Siege breakers, diggers (T-824): once its party has come (`ARRIVAL_TICKS`), while the goal
 * is shut away, a digger plans its tunnel (`planTunnel`) from the party's loiter tile and keeps it
 * unless blocked; walks to the tile it digs from and works the next tile a tick on each think
 * (`kind.digTicks` a tile), holding the loiter clock; is heard (`soundTunnel`); and when the tunnel
 * opens onto the fortress's ground it emits `TunnelBroke` and the party goes back to `approach`
 * through it. True when this was its think.
 */
export function digThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, role: string, kind: DiggerKind, ctx: TickContext, targets?: readonly FortressTarget[],
  atFace?: (plan: BreachPlan, face: TileIndex) => boolean): boolean {
  if (ctx.tick - P.arrivedTick < ARRIVAL_TICKS) return false;
  const plans = (P.breach ??= {});
  let plan = plans[role];
  if (plan?.broke === true || P.state === 'retreat') {
    if (plan !== undefined) plan.working = false;
    return false;
  }
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const want = partyLabel(P, pos, ctx);
  if (P.goalUnreachable !== true) {
    if (plan !== undefined) plan.working = false;
    return false;
  }
  const blocked = plan?.route !== undefined && ((plan.step ?? 1) < plan.route.length || ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS) &&
    !tunnelHolds(plan, want, kind, ctx);
  if (plan === undefined || blocked || (plan.route === undefined && ctx.tick - plan.plannedTick >= BREACH_REPLAN_TICKS)) {
    // From the loiter tile; once in the tunnel, from where it stands (the tunnel is the party's ground).
    const seed = plan?.route !== undefined || pathing.labelOf(P.goalTile, 'walker') !== want || !pathing.passable(P.goalTile, 'walker') ? pos : P.goalTile;
    const route = planTunnel(P, seed, kind, ctx);
    plan = route === null ? noTunnel(ctx.tick) : { ...noTunnel(ctx.tick), route, step: 1, done: 0, tile: route[1] ?? -1,
      ...(plan?.heard === true ? { heard: true } : {}), ...(plan?.close === true ? { close: true } : {}) };
    plans[role] = plan;
  }
  const route = plan.route;
  if (route === undefined) return false;
  let step = plan.step ?? 1;
  // A tile already open (dug by the fortress, say) needs no work.
  while (step < route.length && !moveWorks((route[step - 1] as TileIndex), (route[step] as TileIndex), map)) step += 1;
  plan.step = step;
  if (step >= route.length) {
    breakThrough(m, H, P, plan, route, ctx, role);
    return false;
  }
  const stand = (route[step - 1] as TileIndex);
  const face = (route[step] as TileIndex);
  plan.tile = face;
  if (pos !== stand) {
    plan.working = false;
    const outcome = ctx.world.services.movement?.walkTo(m, stand, 'combat', ctx);
    // A tile it cannot come to: the tunnel is planned again later.
    if (outcome === 'unreachable') plans[role] = { ...noTunnel(ctx.tick), ...(plan.heard === true ? { heard: true } : {}) };
    return true;
  }
  // T-825: the rockgnaw's driver: the beast waits for it, may slip its chain, and stops while its
  // driver defaces an engraving (`gnawAtFace`).
  if (atFace?.(plan, face) === true) return true;
  plan.working = true;
  plan.done = (plan.done ?? 0) + 1;
  holdLoiter(P);
  soundTunnel(m, H, plan, face, ctx, targets ?? fortressTargets(ctx), role);
  if (plan.done < ticksAt(kind, face, ctx)) return true;
  cutTunnel(stand, face, ctx);
  plan.done = 0;
  plan.step = step + 1;
  while (plan.step < route.length && !moveWorks((route[plan.step - 1] as TileIndex), (route[plan.step] as TileIndex), map)) plan.step += 1;
  if (plan.step < route.length) {
    plan.tile = (route[plan.step] as TileIndex);
    return true;
  }
  breakThrough(m, H, P, plan, route, ctx, role);
  return true;
}

/**
 * 18 § Siege breakers, diggers: the last tile is dug and the tunnel is open onto the fortress's
 * ground. `TunnelBroke`; the party goes back to `approach` (its goal is chosen again once 22's
 * labels have joined the two, on 03's `TilesChanged`), and a failed walk is tried again.
 */
function breakThrough(m: EntityId, H: Hostile, P: Party, plan: BreachPlan, route: readonly TileIndex[], ctx: TickContext, role: string): void {
  const end = route[route.length - 1] as TileIndex;
  plan.broke = true;
  plan.working = false;
  plan.plannedTick = ctx.tick;
  ctx.emit({ type: 'TunnelBroke', partyId: H.partyId, id: m, tile: route[route.length - 2] ?? end, into: end, ...diggerField(role) });
  P.walkUnreachable = false;
  if (P.state === 'loiter' || P.state === 'approach') {
    P.state = 'approach';
    P.stateSince = ctx.tick;
    delete P.goalIdleSince;
  }
}

/** The tunnel events name a digger other than the sapper (T-825: `digger: 'rockgnaw'`); the sapper's stay as they were. */
function diggerField(role: string): { digger?: string } {
  return role === SAPPER_ROLE ? {} : { digger: role };
}

// ---------------------------------------------------------------------------------------------
// The rockgnaw and its driver (T-825). A blind beast, chained and goaded on by a Gloam driver who
// walks behind it, gnaws a tunnel through rock, soil and ore on the diggers' frame. It does not love
// its masters: on each day it works it may slip its chain, and it slips it at once when its driver
// falls, is caged or runs. Loose, it is nobody's: it turns on the nearest creature (most often a
// Gloam) for a few hours, then burrows away and is gone.
// ---------------------------------------------------------------------------------------------

/** Chebyshev distance in x, y and z. */
function cube(a: TileIndex, b: TileIndex, map: Map3D): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
}

/** The party's driver: its first living member of the `driver` role, or 0. */
function driverOf(P: Party, entities: TickContext['world']['entities']): EntityId {
  return P.members.find((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === DRIVER_ROLE) ?? 0;
}

/** The party's rockgnaw while chained: its living member of the `rockgnaw` role, or 0. */
function gnawOf(P: Party, entities: TickContext['world']['entities']): EntityId {
  return P.members.find((id) => entities.alive(id) && entities.get(id, C.Hostile)?.role === ROCKGNAW_ROLE && entities.get(id, C.Hostile)?.loose === undefined) ?? 0;
}

/**
 * 18 § Siege breakers, the rockgnaw: whether it slips its chain on day `day` of its work, one day in
 * `ROCKGNAW_SLIP_ODDS`, by its id and the day (a mixing hash, as nerve's spread is drawn; no draw).
 */
export function slipsOnDay(m: EntityId, day: number): boolean {
  let h = Math.imul(m ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(day + 1, 0x85ebca6b);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) % ROCKGNAW_SLIP_ODDS === 0;
}

/**
 * 18 § Siege breakers, the rockgnaw (T-825), called first on each of its thinks: a loose rockgnaw
 * goes about its few hours (`looseThink`); a chained one whose driver has fallen (dead, down,
 * caged) or runs slips its chain. True when this was its think.
 */
export function rockgnawChain(m: EntityId, H: Hostile, P: Party | undefined, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== ROCKGNAW_ROLE) return false;
  if (H.loose !== undefined) {
    looseThink(m, H, pos, ctx);
    return true;
  }
  // A party going home takes its beast with it, chained.
  if (P === undefined || P.state === 'retreat' || ctx.tick - P.arrivedTick < ARRIVAL_TICKS) return false;
  const driver = driverOf(P, ctx.world.entities);
  if (driver !== 0 && standing(ctx.world.entities, driver)) return false;
  slipChain(m, H, P, pos, 'driver', ctx);
  return true;
}

/**
 * 18 § Siege breakers, the rockgnaw slips its chain: it leaves its party (counted as one that fled),
 * is nobody's (`hostile:feral`, hostile to the fortress, and to whatever it turns on), and its
 * tunnel stops. `RockgnawLoose { partyId, id, tile, cause }`: `chain` on a day's slip, `driver` when
 * its driver fell or ran.
 */
function slipChain(m: EntityId, H: Hostile, P: Party, pos: TileIndex, cause: 'chain' | 'driver', ctx: TickContext): void {
  const entities = ctx.world.entities;
  const partyId = H.partyId;
  countCasualty(P, H, 'fled', ctx.tick);
  P.members = P.members.filter((id) => id !== m);
  if (P.leaderId === m) P.leaderId = P.members.find((id) => entities.alive(id)) ?? 0;
  const plan = (P.breach ??= {})[ROCKGNAW_ROLE] ??= noTunnel(ctx.tick);
  plan.working = false;
  plan.loose = true;
  H.partyId = 0;
  H.loose = ctx.tick;
  H.behaviorState = 'loose';
  H.breakingDoorId = 0;
  const creature = entities.get(m, C.Creature);
  if (creature !== undefined) creature.faction = 'hostile:feral';
  ctx.world.services.combat?.clearTarget(m);
  ctx.emit({ type: 'RockgnawLoose', partyId, id: m, tile: pos, cause });
}

/**
 * 18 § Siege breakers, the loose rockgnaw: for `ROCKGNAW_LOOSE_TICKS` it turns on the nearest
 * creature it can reach within `ROCKGNAW_LOOSE_RADIUS` (on its level or one either side; awake and
 * out of a cage; the nearest, then the lowest id), keeping the one it holds while it can; then it
 * burrows away into the deep and is gone (`RockgnawGone`), without the loot it had.
 */
function looseThink(m: EntityId, H: Hostile, pos: TileIndex, ctx: TickContext): void {
  const entities = ctx.world.entities;
  if (entities.get(m, C.Body)?.conscious === false) return;
  const combat = ctx.world.services.combat;
  if (ctx.tick - (H.loose ?? ctx.tick) >= ROCKGNAW_LOOSE_TICKS) {
    combat?.clearTarget(m);
    // What it took in the hall lies where it went in.
    if (ctx.readers.has('13')) for (const id of ctx.readers.of<ItemsReader>('13').carriedItems(m)) ctx.world.services.items?.dropAt(id, pos);
    ctx.emit({ type: 'RockgnawGone', id: m, tile: pos });
    entities.destroy(m);
    return;
  }
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const prey = (id: EntityId): number => {
    if (id === m || !entities.alive(id) || isBodiless(entities, id)) return -1;
    if ((entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0 || entities.get(id, C.Body)?.conscious === false) return -1;
    const at = positionOf(id, ctx);
    if (at < 0 || Math.abs(map.zOf(at) - map.zOf(pos)) > 1) return -1;
    const d = chebyshevDist(at, pos, map);
    return d <= ROCKGNAW_LOOSE_RADIUS && pathing.reachable(pos, at, 'walker') ? d : -1;
  };
  const held = combat?.targetOf(m) ?? 0;
  if (held !== 0 && prey(held) >= 0) return;
  let best: EntityId = 0;
  let bestD = Infinity;
  for (const id of entities.with(C.Creature)) {
    const d = prey(id);
    if (d < 0 || d > bestD || (d === bestD && id > best)) continue;
    best = id;
    bestD = d;
  }
  if (best !== 0) combat?.setTarget(m, best);
  else if (held !== 0) combat?.clearTarget(m);
}

/**
 * 18 § Siege breakers, the rockgnaw (T-825): while its party's goal is shut away and it is chained,
 * it gnaws the party's tunnel on the diggers' frame (`digThink`, `ROCKGNAW_DIGS`), held by its
 * driver (`gnawAtFace`). Once through, it is the first out: it makes for the goal while its party
 * is in `approach`. True when this was its think.
 */
export function rockgnawThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext, targets?: readonly FortressTarget[]): boolean {
  if (H.role !== ROCKGNAW_ROLE || H.loose !== undefined) return false;
  const plan = P.breach?.[ROCKGNAW_ROLE];
  if (plan?.broke === true) {
    if (P.state !== 'approach' || P.goalTile === 0 || pos === P.goalTile) return false;
    ctx.world.services.movement?.walkTo(m, P.goalTile, 'combat', ctx);
    return true;
  }
  // It gnaws in from outside (`ROCKGNAW_DIGS.startsOn`): a party that loiters in the fortress,
  // through a broken gate or an old tunnel, plans no tunnel, so a second line holds against it.
  return digThink(m, H, P, pos, ROCKGNAW_ROLE, ROCKGNAW_DIGS, ctx, targets, (p, face) => gnawAtFace(m, H, P, pos, p, face, ctx));
}

/**
 * The rockgnaw at its face, before a stroke: it waits for its driver (within `ROCKGNAW_DRIVE_RADIUS`);
 * on the first stroke of each day it may slip its chain (`slipsOnDay`); and at an engraved wall it
 * waits while its driver defaces it, `DEFACE_TICKS` (`EngravingDefaced`), holding the loiter clock.
 * True when it does not gnaw this think.
 */
function gnawAtFace(m: EntityId, H: Hostile, P: Party, pos: TileIndex, plan: BreachPlan, face: TileIndex, ctx: TickContext): boolean {
  const map = ctx.world.map;
  const driver = driverOf(P, ctx.world.entities);
  const driverAt = driver === 0 ? -1 : positionOf(driver, ctx);
  if (driverAt < 0 || cube(driverAt, pos, map) > ROCKGNAW_DRIVE_RADIUS) {
    plan.working = false;
    return true;
  }
  const day = Math.floor(ctx.tick / TICKS_PER_DAY);
  if (plan.slipDay !== day) {
    plan.slipDay = day;
    if (slipsOnDay(m, day)) {
      slipChain(m, H, P, pos, 'chain', ctx);
      return true;
    }
  }
  if (map.hasFlag(face, TileFlag.Engraved)) {
    plan.working = true;
    plan.defacing = (plan.defacing ?? 0) + 1;
    holdLoiter(P);
    if (plan.defacing >= DEFACE_TICKS) {
      ctx.terrain.defaceEngraving?.(face);
      if (map.hasFlag(face, TileFlag.Engraved)) ctx.terrain.setFlag(face, TileFlag.Engraved, false);
      delete plan.defacing;
      ctx.emit({ type: 'EngravingDefaced', partyId: H.partyId, id: driver, tile: face });
    }
    return true;
  }
  return false;
}

/**
 * 18 § Siege breakers, the driver (T-825): while its party's rockgnaw is chained and its tunnel not
 * yet through, it walks behind the beast (on the tunnel's tile before the beast's, or beside it),
 * goading it on. True when this was its think; false leaves it to its party as a weak raider.
 */
export function driverThink(m: EntityId, H: Hostile, P: Party, pos: TileIndex, ctx: TickContext): boolean {
  if (H.role !== DRIVER_ROLE || P.state === 'retreat' || P.goalUnreachable !== true) return false;
  const entities = ctx.world.entities;
  const gnaw = gnawOf(P, entities);
  const plan = P.breach?.[ROCKGNAW_ROLE];
  if (gnaw === 0 || plan === undefined || plan.broke === true || plan.loose === true) return false;
  const gnawAt = positionOf(gnaw, ctx);
  if (gnawAt < 0) return false;
  const map = ctx.world.map;
  const route = plan.route ?? [];
  const step = plan.step ?? 1;
  // Behind the beast in its tunnel: the tile before its stand, once it has gone in that far.
  const behind = step >= 2 && route[step - 1] === gnawAt ? (route[step - 2] as TileIndex) : gnawAt;
  if (pos === behind || (behind === gnawAt && cube(pos, gnawAt, map) <= 1)) return true;
  ctx.world.services.movement?.walkTo(m, behind, 'combat', ctx);
  return true;
}
