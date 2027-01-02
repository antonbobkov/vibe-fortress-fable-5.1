/**
 * 16 § Squads, *Brought in* (T-1948): a soldier who lies senseless, or bleeds, outside the alert's locked doors is brought in while no foe
 * is near them. A comrade on duty carries one who cannot walk; one on his feet walks. The squad's record names the doors, 14 opens
 * them for it, and each locks again once both are inside it.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { ALERT_FOE_STEPS } from '@systems/defense/constants';
import { bleedsOn, liesUnderFire } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import { LET_GO_TICKS_PER_TILE } from '@systems/jobs/constants';
import { CARRY_IN_LOOK_TICKS, CARRY_IN_STEPS, CARRY_IN_TICKS, CARRY_IN_WALK } from './constants';
import type { TargetManager } from './targets';
import { quietFor } from './ward-call';

type CarryIn = NonNullable<Squad['carryIn']>;

const NOBODY: ReadonlySet<TileIndex> = new Set();

function tileOf({ entities, map }: ReaderSetLike, id: EntityId): TileIndex {
  const p = entities.get(id, C.Position);
  return p === undefined ? -1 : map.index(p.x, p.y, p.z);
}

/** Whether a dwarf is one to be brought in: a living patient who is senseless, or whose wound bleeds on with no bandage. */
function needsIt({ entities }: ReaderSetLike, id: EntityId): boolean {
  const body = entities.get(id, C.Body);
  return entities.alive(id) && entities.has(id, C.Patient) && body !== undefined && (!body.conscious || bleedsOn(body));
}

/** Whether a member is a comrade who can go for him: on duty, on his feet, no patient, no foe before him, and one who hauls. */
function canBear(view: ReaderSetLike, jobs: JobsReader, targets: TargetManager, id: EntityId): boolean {
  const { entities } = view;
  return entities.alive(id) && entities.get(id, C.Soldier)?.onDuty === true && entities.get(id, C.Soldier)?.duel === undefined && entities.get(id, C.Body)?.conscious === true &&
    !entities.has(id, C.Patient) && targets.targetOf(id) === 0 && bearsIn(view, id) === 0 && entities.get(id, C.Brain)?.behavior === 'duty' && jobs.laborEnabled(id, 'hauling') &&
    !(view.has('17') && !view.of<{ canWork(id: EntityId): boolean }>('17').canWork(id));
}

/** Whether a dwarf bears another in by this rule now (`carriesHome`, whatever squad he is in). */
export function bearsIn({ entities }: ReaderSetLike, id: EntityId): EntityId {
  for (const squadId of entities.with(C.Squad)) {
    const c = entities.get(squadId, C.Squad)?.carryIn;
    if (c !== undefined && c.over !== true && c.bearerId === id) return c.memberId;
  }
  return 0;
}

/** One tick of it for a squad: whom it has brought in, by whom and through which doors; or that the doors are to shut. */
export function stepCarryIn(ctx: TickContext, squad: Squad, alert: Alert, targets: TargetManager): void {
  const was = squad.carryIn;
  const entities = ctx.world.entities as EntityStore;
  const view = ctx.readers;
  if (was === undefined && (alert !== 'hearth' || ctx.tick % CARRY_IN_LOOK_TICKS !== 0 || !squad.members.some((m) => entities.has(m, C.Patient)))) return;
  if (alert === 'calm' || !view.has('14') || !view.has('11')) {
    delete squad.carryIn;
    return;
  }
  const buildings = view.of<BuildingsReader>('14');
  const jobs = view.of<JobsReader>('11');
  if (was !== undefined) {
    const next = goesOn(ctx, view, buildings, jobs, was, targets);
    if (next === null) delete squad.carryIn;
    else if (next !== was) squad.carryIn = next;
    return;
  }
  for (const who of squad.members) {
    const begun = needsIt(view, who) ? begin(ctx, view, buildings, jobs, squad, who, targets) : null;
    if (begun === null) continue;
    squad.carryIn = begun;
    ctx.emit({ type: 'CarryInBegan', dwarfId: who, bearerId: begun.bearerId ?? 0, doorId: begun.doors[0] as EntityId, tile: tileOf(view, who), how: begun.bearerId === undefined ? 'walks' : 'carried' });
    return;
  }
}

/** Whether a great beast that is let be has gone for somebody, within `ALERT_FOE_STEPS` tiles: it comes in at no door, but at whoever goes out to him. */
function beastAt({ entities, map }: ReaderSetLike, tile: TileIndex): boolean {
  const { x, y, z } = map.unpack(tile);
  return entities.with(C.Hostile).some((id) => {
    const h = entities.get(id, C.Hostile);
    const p = entities.get(id, C.Position);
    return h?.quiet === true && h.behaviorState === 'attack' && p !== undefined && Math.max(Math.abs(p.x - x), Math.abs(p.y - y), Math.abs(p.z - z)) <= ALERT_FOE_STEPS;
  });
}

function begin(ctx: TickContext, view: ReaderSetLike, buildings: BuildingsReader, jobs: JobsReader, squad: Squad, who: EntityId, targets: TargetManager): CarryIn | null {
  const { entities, map, pathing } = view;
  const at = tileOf(view, who);
  if (at < 0) return null;
  const doors = buildings.lockedWay(at);
  const door = doors[0] === undefined ? undefined : buildings.get(doors[0]);
  if (door === undefined || liesUnderFire(view, who) || beastAt(view, at)) return null;
  const far = (a: TileIndex, b: TileIndex): number => {
    const [p, q] = [map.unpack(a), map.unpack(b)];
    return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + Math.abs(p.z - q.z);
  };
  const toDoor = far(at, door.origin);
  // A long way only while no foe is in his sight.
  let long = toDoor > CARRY_IN_STEPS;
  if (long && !quietFor(view, who)) return null;
  // Somebody who can come to him, out there or beside the lid he lies on, has his bandage in hand: brought in, he would be taken away from it.
  if ((jobs.byKey(`stop_bleeding:${who}`)?.workerId ?? 0) !== 0) return null;
  const senseless = entities.get(who, C.Body)?.conscious === false;
  // One on his feet comes by himself: when he is on his way, and not at a foe.
  if (!senseless && entities.get(who, C.Brain)?.behavior !== 'patient') return null;
  let walk = toDoor;
  let bearerId: EntityId = 0;
  if (senseless) {
    const inner = buildings.innerTile(doors[doors.length - 1] as EntityId);
    let best = Infinity;
    for (const squadId of entities.with(C.Squad)) {
      const other = entities.get(squadId, C.Squad);
      for (const m of other?.members ?? []) {
        const from = m === who ? -1 : tileOf(view, m);
        if (from < 0 || !canBear(view, jobs, targets, m)) continue;
        // Out there with him, or behind the last of the doors.
        const outside = pathing.reachable(from, at, 'walker');
        if (!outside && (inner < 0 || !pathing.reachable(from, inner, 'walker'))) continue;
        const way = (outside ? far(from, at) : far(from, door.origin) + toDoor) + toDoor;
        if (way >= best && !(way === best && other === squad && m < bearerId)) continue;
        best = way;
        bearerId = m;
      }
    }
    if (bearerId === 0) return null;
    walk = best;
  }
  // Nobody goes out for one who is dead before he is in.
  if (!long && walk > CARRY_IN_WALK) {
    if (!quietFor(view, who)) return null;
    long = true;
  }
  if (walk * LET_GO_TICKS_PER_TILE >= jobs.bleedsFor(who) || buildings.foesNearDoor(door.id, NOBODY, ALERT_FOE_STEPS + walk) !== null) return null;
  const ticks = walk * LET_GO_TICKS_PER_TILE;
  return { memberId: who, since: ctx.tick, doors, ...(bearerId === 0 ? {} : { bearerId }), ...(long && ticks > CARRY_IN_TICKS ? { ticks } : {}) };
}

/** The record as it stands this tick: with the doors somebody of them is still outside of; null once it is done with. */
function goesOn(ctx: TickContext, view: ReaderSetLike, buildings: BuildingsReader, jobs: JobsReader, s: CarryIn, targets: TargetManager): CarryIn | null {
  const { entities } = view;
  const at = tileOf(view, s.memberId);
  if (at < 0 || !entities.alive(s.memberId)) return null;
  // Whom it could not bring in is left till he lies there no more.
  if (s.over === true) return entities.has(s.memberId, C.Patient) && buildings.lockedWay(at).length > 0 ? s : null;
  const carrier = jobs.carrierOf(s.memberId);
  const senseless = entities.get(s.memberId, C.Body)?.conscious === false;
  let bearerId = s.bearerId ?? 0;
  if (!senseless && carrier === 0) bearerId = 0;
  const by = bearerId === 0 ? -1 : tileOf(view, bearerId);
  const doors = s.doors.filter((id) => !buildings.withinDoor(id, at) || (by >= 0 && !buildings.withinDoor(id, by)));
  if (doors.length === 0) return null;
  if (!entities.has(s.memberId, C.Patient)) return null;
  if (ctx.tick - s.since >= (s.ticks ?? CARRY_IN_TICKS)) return { memberId: s.memberId, since: s.since, doors: [], over: true };
  if (bearerId !== 0 && carrier !== bearerId) {
    const behavior = entities.get(bearerId, C.Brain)?.behavior;
    if (!entities.alive(bearerId) || entities.has(bearerId, C.Patient) || targets.targetOf(bearerId) !== 0 || (behavior !== 'duty' && behavior !== 'work' && behavior !== 'retreat')) return null;
  } else if (bearerId === 0 && senseless) return null;
  // § Hearth alert retreat (19), A foe at the door: nearer than the two of them, it shuts on them.
  const comes = (!senseless || carrier !== 0) && !buildings.withinDoor(doors[0] as EntityId, at);
  const foes = buildings.foesNearDoor(doors[0] as EntityId, comes ? new Set([at]) : NOBODY, ALERT_FOE_STEPS);
  if (foes !== null) {
    ctx.emit({ type: 'CarryInStopped', dwarfId: s.memberId, bearerId, doorId: doors[0] as EntityId, foes: foes.foes, tile: at });
    return null;
  }
  if (doors.length === s.doors.length && bearerId === (s.bearerId ?? 0)) return s;
  return { memberId: s.memberId, since: s.since, doors, ...(bearerId === 0 ? {} : { bearerId }), ...(s.ticks === undefined ? {} : { ticks: s.ticks }) };
}
